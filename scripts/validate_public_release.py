#!/usr/bin/env python3
"""Check the v0.1 public-release contract and optionally export its explicit allowlist.

This does not inspect the truth of manual approval or grant publication rights.
It is a conservative structured-data gate, not a general JSON Schema engine.
Binary meshes require a future dedicated inspector and are refused here.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import math
import os
import re
import shutil
import sys
import tempfile
from datetime import datetime
from fractions import Fraction
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
SCHEMAS = ROOT / 'schema'
PRIVATE_KEYS = {'raw_video', 'raw_frames', 'source_media_path', 'local_path', 'private_path',
                'model_weights', 'access_token', 'api_key', 'authorization', 'password',
                'private_evidence', 'source_bytes', 'image_base64', 'audio_base64', 'texture'}
PRIVATE_PATH = re.compile(r'(?i)(?:[a-z]:[\\/]|(?:file|blob|data):|/(?:home|users|workspace|tmp|root)/|\\\\)')
MEDIA_PATH = re.compile(r'(?i)\.(?:mp4|mov|mkv|webm|avi|mp3|wav|flac|png|jpe?g|webp|npz|pt|pth|pkl|ckpt|safetensors)(?:$|[?#])')
SAFE_PATH = re.compile(r'^[A-Za-z0-9][A-Za-z0-9._/-]*$')


def read_json(path: Path):
    def bad_constant(value):
        raise ValueError(f'Non-finite JSON number {value}')
    return json.loads(path.read_text(encoding='utf-8'), parse_constant=bad_constant)


def shape(value, spec, root, path='$'):
    """Implement only the validation keywords used in our checked-in v0.1 profile."""
    errors = []
    if '$ref' in spec:
        target = root
        for piece in spec['$ref'].removeprefix('#/').split('/'):
            target = target[piece]
        return shape(value, target, root, path)
    if 'anyOf' in spec and all(shape(value, s, root, path) for s in spec['anyOf']):
        return [f'{path}: no permitted shape matched']
    kinds = spec.get('type', [])
    kinds = [kinds] if isinstance(kinds, str) else kinds
    matches = {'null': value is None, 'object': isinstance(value, dict),
               'array': isinstance(value, list), 'string': isinstance(value, str),
               'boolean': isinstance(value, bool),
               'integer': isinstance(value, int) and not isinstance(value, bool),
               'number': isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)}
    if kinds and not any(matches.get(k, False) for k in kinds):
        return [f'{path}: expected {kinds}']
    if 'const' in spec and json.dumps(value, sort_keys=True) != json.dumps(spec['const'], sort_keys=True):
        errors.append(f'{path}: must equal {spec["const"]!r}')
    if 'enum' in spec and not any(json.dumps(value, sort_keys=True) == json.dumps(v, sort_keys=True) for v in spec['enum']):
        errors.append(f'{path}: not an allowed value')
    if isinstance(value, dict):
        props = spec.get('properties', {})
        for key in spec.get('required', []):
            if key not in value: errors.append(f'{path}.{key}: required')
        for key, child in value.items():
            if key in props: errors.extend(shape(child, props[key], root, f'{path}.{key}'))
            elif spec.get('additionalProperties') is False: errors.append(f'{path}.{key}: unknown/private fields are refused')
    if isinstance(value, list):
        if len(value) < spec.get('minItems', 0): errors.append(f'{path}: too few items')
        if len(value) > spec.get('maxItems', float('inf')): errors.append(f'{path}: too many items')
        for i, child in enumerate(value):
            if 'items' in spec: errors.extend(shape(child, spec['items'], root, f'{path}[{i}]'))
    if isinstance(value, str):
        if len(value) < spec.get('minLength', 0): errors.append(f'{path}: empty/short value')
        if 'pattern' in spec and not re.search(spec['pattern'], value): errors.append(f'{path}: invalid pattern')
        if spec.get('format') == 'date-time':
            try:
                dt = datetime.fromisoformat(value.replace('Z', '+00:00'))
                if dt.tzinfo is None: raise ValueError('timezone required')
            except ValueError: errors.append(f'{path}: expected timestamp with timezone')
        if spec.get('format') == 'uri':
            url = urlsplit(value)
            if url.scheme != 'https' or not url.netloc or url.username or url.password:
                errors.append(f'{path}: only public HTTPS URLs are permitted')
    if isinstance(value, (float, int)) and not isinstance(value, bool):
        if value < spec.get('minimum', -math.inf): errors.append(f'{path}: below minimum')
        if value > spec.get('maximum', math.inf): errors.append(f'{path}: above maximum')
        if value <= spec.get('exclusiveMinimum', -math.inf): errors.append(f'{path}: must exceed minimum')
    for sub in spec.get('allOf', []): errors.extend(shape(value, sub, root, path))
    if 'if' in spec and not shape(value, spec['if'], root, path):
        errors.extend(shape(value, spec.get('then', {}), root, path))
    return errors


def privacy_scan(value, path='$'):
    errors = []
    if isinstance(value, dict):
        for key, child in value.items():
            if key.lower() in PRIVATE_KEYS: errors.append(f'{path}.{key}: private field refused')
            errors.extend(privacy_scan(child, f'{path}.{key}'))
    elif isinstance(value, list):
        for i, child in enumerate(value): errors.extend(privacy_scan(child, f'{path}[{i}]'))
    elif isinstance(value, str):
        if PRIVATE_PATH.search(value): errors.append(f'{path}: local/embedded/private asset reference refused')
        if MEDIA_PATH.search(value): errors.append(f'{path}: source media/model asset reference refused')
        if value.startswith('https://'):
            u = urlsplit(value)
            if u.query and re.search(r'(?i)(token|signature|credential|api.?key|expires|x-amz)', u.query):
                errors.append(f'{path}: signed/private URL refused')
    return errors


def validate(manifest_path: Path):
    manifest = read_json(manifest_path)
    schema = read_json(SCHEMAS / 'program.schema.json')
    errors = shape(manifest, schema, schema) + privacy_scan(manifest)
    if errors: return manifest, [], errors
    kind = manifest['data_kind']
    tl = manifest['timeline']
    fps = Fraction(tl['nominal_fps']['num'], tl['nominal_fps']['den'])
    if fps <= 0: errors.append('nominal_fps must be positive')
    if tl['sampling'] == 'constant_rate' and fps > 0 and abs(float(tl['frame_count'] / fps) - tl['duration_seconds']) > 1e-8:
        errors.append('duration must equal frame_count / nominal_fps for constant-rate data')
    if kind == 'research': errors.append('Research candidates are internal-only; this gate will not export them')
    if kind == 'synthetic':
        if manifest['program']['athlete'] is not None or manifest['program']['event'] is not None:
            errors.append('Synthetic fixtures must not be attributed to real athletes/events')
        if manifest['rights']['status'] != 'original_synthetic': errors.append('Synthetic fixtures need original_synthetic rights classification')
    if kind == 'released':
        review, rights = manifest['review'], manifest['rights']
        if not review['reviewed_at'] or not review['reviewer_public_alias'] or not review['evidence_asset_ids']:
            errors.append('Real release requires dated manual approval, public reviewer alias and evidence assets')
        if not rights['records'] or any(r['review_status'] != 'accepted' for r in rights['records']):
            errors.append('Real release requires explicitly accepted rights records')
        required_rights = {'source_access', 'derived_data', 'scene_geometry', 'model_and_code'}
        if manifest['capabilities']['body_pose']['available'] or manifest['capabilities']['body_mesh']['available']:
            required_rights.add('body_asset')
        if not required_rights <= {r['scope'] for r in rights['records']}:
            errors.append('Rights records do not cover every enabled capability and source access')
        for name in ('geometry', 'trajectory', 'body_pose', 'body_mesh'):
            cap = manifest['capabilities'][name]
            if cap['available'] and cap['status'] != 'validated': errors.append(f'{name}: enabled real-release capability must be validated')
        for name in ('solver_version', 'scene_version', 'calibration_version'):
            if not manifest['reconstruction'][name]: errors.append(f'{name}: immutable reconstruction identity is required')
        if manifest['coordinates']['position_unit'] == 'm' and manifest['coordinates']['scale_status'] != 'calibrated':
            errors.append('Real metric positions require calibrated scale')
        if len(tl['shots']) > 1 and manifest['quality']['cross_shot_status'] != 'verified':
            errors.append('Continuous multi-shot releases require verified cross-shot registration')
    if manifest['measurement']['trajectory_semantic'] != 'estimated_center_of_mass_projection' and manifest['measurement']['is_body_center_of_mass']:
        errors.append('Root/pelvis projection cannot be labelled body centre of mass')
    previous_end = 0
    shot_ids = set()
    for shot_number, shot in enumerate(tl['shots']):
        if shot['id'] in shot_ids: errors.append('Duplicate shot id')
        shot_ids.add(shot['id'])
        if shot['start_frame'] != previous_end or shot['end_frame_exclusive'] <= shot['start_frame']:
            errors.append('Shots must form ordered, non-overlapping contiguous frame ranges')
        previous_end = shot['end_frame_exclusive']
        if kind == 'released' and shot_number < len(tl['shots']) - 1 and shot['continuity_after'] != 'verified':
            errors.append('Every real cross-shot boundary needs explicit verified continuity')
        if kind == 'released' and (shot['mapping'] in ('unverified', 'synthetic') or shot['source_frame0'] is None or shot['source_pts0'] is None or shot['public_source_id'] is None):
            errors.append('Real shots require verified source identity and origin mapping')
    if previous_end != tl['frame_count']: errors.append('Shot ranges must cover the declared timeline')
    for gap in tl['missing_intervals']:
        if not 0 <= gap['start_frame'] < gap['end_frame_exclusive'] <= tl['frame_count']:
            errors.append('Missing interval is outside timeline')
    assets = []; all_ids = set(); all_paths = set(); complete_frames = []; asset_ids_by_kind = {}
    frame_schema = read_json(SCHEMAS / 'frame.schema.json')
    base = manifest_path.parent.resolve()
    for asset in manifest['assets']:
        aid, rel = asset['id'], asset['path']
        if aid in all_ids: errors.append(f'Duplicate asset id: {aid}')
        all_ids.add(aid); asset_ids_by_kind[aid] = asset['kind']
        if rel in all_paths or rel in ('manifest.json', 'program.schema.json', 'frame.schema.json'):
            errors.append(f'{aid}: duplicate or reserved asset path'); continue
        all_paths.add(rel)
        pieces = rel.split('/')
        if not SAFE_PATH.fullmatch(rel) or any(p in ('', '.', '..') or p.startswith('.') for p in pieces):
            errors.append(f'{aid}: unsafe asset path'); continue
        path = base.joinpath(*pieces)
        if any(base.joinpath(*pieces[:i]).is_symlink() for i in range(1, len(pieces)+1)):
            errors.append(f'{aid}: symlink assets refused'); continue
        if not path.is_file() or not path.resolve().is_relative_to(base):
            errors.append(f'{aid}: missing or escaping asset'); continue
        # The initial exporter deliberately supports only inspectable JSON assets.
        if path.suffix.lower() != '.json' or asset['media_type'] != 'application/json':
            errors.append(f'{aid}: asset format needs a dedicated inspector; only JSON is enabled'); continue
        if asset['kind'] == 'body_geometry':
            errors.append(f'{aid}: body geometry needs a dedicated geometry/license inspector'); continue
        raw = path.read_bytes()
        if len(raw) != asset['bytes'] or hashlib.sha256(raw).hexdigest() != asset['sha256']:
            errors.append(f'{aid}: checksum or byte count mismatch'); continue
        payload = read_json(path)
        errors.extend(privacy_scan(payload, aid))
        if kind == 'released' and asset['review_status'] != 'accepted': errors.append(f'{aid}: asset has not been accepted')
        if asset['kind'] in ('frame_data', 'illustrative_sample'):
            frames = payload.get('frames') if isinstance(payload, dict) else None
            if not isinstance(frames, list): errors.append(f'{aid}: expected object with frames array'); continue
            previous_index = -1
            previous_pts = None
            for sample in frames:
                frame_errors = shape(sample, frame_schema, frame_schema, aid)
                errors.extend(frame_errors)
                if frame_errors: continue
                i = sample['index']
                if i <= previous_index or i >= tl['frame_count']: errors.append(f'{aid}: frame indices must be increasing within timeline')
                previous_index = i
                if sample['shot_id'] not in shot_ids: errors.append(f'{aid}: unknown frame shot')
                matched_shot = next((s for s in tl['shots'] if s['id'] == sample['shot_id']), None)
                if matched_shot and not matched_shot['start_frame'] <= i < matched_shot['end_frame_exclusive']:
                    errors.append(f'{aid}: frame {i} is outside its named shot')
                pts = Fraction(sample['pts']['num'], sample['pts']['den'])
                if previous_pts is not None and pts <= previous_pts: errors.append(f'{aid}: timestamps must be strictly increasing')
                previous_pts = pts
                if sample['position'] is not None and abs(sample['position'][2]) > 1e-8:
                    errors.append(f'{aid}: projected trajectory must lie on the z=0 ice plane')
                if tl['sampling'] == 'constant_rate' and fps > 0 and Fraction(sample['pts']['num'], sample['pts']['den']) != Fraction(i, 1) / fps:
                    errors.append(f'{aid}: frame {i} has inconsistent program timestamp')
                in_gap = any(g['start_frame'] <= i < g['end_frame_exclusive'] for g in tl['missing_intervals'])
                if in_gap != (sample['sample_kind'] == 'missing'): errors.append(f'{aid}: gap annotation disagrees with frame {i}')
                if kind == 'released' and sample['sample_kind'] == 'synthetic': errors.append(f'{aid}: synthetic sample in real release')
                if kind == 'released' and (sample['source_frame0'] is None or sample['source_pts'] is None): errors.append(f'{aid}: frame {i} lacks source identity')
                q = sample['quality']
                if q['position_uncertainty'] is not None and (not q['uncertainty_method'] or min(q['position_uncertainty']) < 0):
                    errors.append(f'{aid}: uncertainty needs a method and nonnegative components')
            if asset['kind'] == 'frame_data': complete_frames.extend(frames)
        assets.append((rel, path, asset['sha256'], asset['bytes']))
    for name in ('geometry', 'trajectory', 'body_pose', 'body_mesh'):
        for aid in manifest['capabilities'][name]['asset_ids']:
            if aid not in all_ids: errors.append(f'{name}: unknown asset id {aid}')
        if kind == 'released' and manifest['capabilities'][name]['available'] and not manifest['capabilities'][name]['asset_ids']:
            errors.append(f'{name}: enabled real capability needs shipped assets')
    for aid in manifest['review']['evidence_asset_ids']:
        if asset_ids_by_kind.get(aid) != 'quality_report': errors.append('Manual evidence must reference a shipped quality_report asset')
    if kind == 'released':
        if sorted(s.get('index', -1) for s in complete_frames) != list(range(tl['frame_count'])):
            errors.append('Released frame_data must contain every frame exactly once, including explicit missing frames')
        if not manifest['capabilities']['geometry']['asset_ids'] or not manifest['capabilities']['trajectory']['asset_ids']:
            errors.append('Real releases need asset-backed geometry and trajectory capabilities')
    return manifest, assets, list(dict.fromkeys(errors))


def export_bundle(manifest_path: Path, assets, destination: Path):
    if destination.exists(): raise ValueError('Export destination must not exist; prevents accidental overwrite or stale assets')
    destination.parent.mkdir(parents=True, exist_ok=True)
    stage = Path(tempfile.mkdtemp(prefix='.rinkspace-export-', dir=destination.parent))
    try:
        shutil.copyfile(manifest_path, stage / 'manifest.json')
        # Fixed schema documents are part of the trusted contract, not project-folder discovery.
        for name in ('program.schema.json', 'frame.schema.json'):
            shutil.copyfile(SCHEMAS / name, stage / name)
        for rel, path, expected_hash, expected_bytes in assets:
            out = stage / rel; out.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, out)
            copied = out.read_bytes()
            if len(copied) != expected_bytes or hashlib.sha256(copied).hexdigest() != expected_hash:
                raise ValueError(f'Asset changed during export: {rel}')
        os.replace(stage, destination)
    finally:
        if stage.exists(): shutil.rmtree(stage)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('manifest', type=Path)
    parser.add_argument('--export-dir', type=Path, help='New destination directory; copy only approved manifest assets plus contract schemas')
    args = parser.parse_args()
    try:
        manifest, assets, errors = validate(args.manifest.resolve())
        if errors:
            print(json.dumps({'eligible':False, 'errors':errors}, ensure_ascii=False, indent=2)); return 1
        if args.export_dir: export_bundle(args.manifest.resolve(), assets, args.export_dir.resolve())
        print(json.dumps({'eligible':True, 'data_kind':manifest['data_kind'],
                          'manual_approval_checked_for_presence_only':manifest['data_kind']=='released',
                          'scientific_accuracy_certified':False, 'rights_granted_by_this_tool':False,
                          'asset_count':len(assets), 'exported_to':str(args.export_dir) if args.export_dir else None}, ensure_ascii=False, indent=2))
        return 0
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(json.dumps({'eligible':False, 'errors':[str(exc)]}, ensure_ascii=False, indent=2)); return 1

if __name__ == '__main__':
    sys.exit(main())
