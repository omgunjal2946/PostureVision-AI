"""Optional one-time download of pinned third-party assets for offline real monitoring.
Run on an internet-connected machine, then restart the application. No install scripts.
The MediaPipe module is the standalone ESM bundle; Three's peer module is stored next to it.
"""
from pathlib import Path
from urllib.request import urlopen
import sys
root=Path(__file__).resolve().parent
assets={
 'vendor/three.module.js':'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js',
 'vendor/three.core.js':'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.core.js',
 'vendor/three-LICENSE':'https://cdn.jsdelivr.net/npm/three@0.180.0/LICENSE',
 'vendor/vision_bundle.mjs':'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs',
 'vendor/wasm/vision_wasm_internal.js':'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm/vision_wasm_internal.js',
 'vendor/wasm/vision_wasm_internal.wasm':'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm/vision_wasm_internal.wasm',
 'vendor/wasm/vision_wasm_nosimd_internal.js':'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm/vision_wasm_nosimd_internal.js',
 'vendor/wasm/vision_wasm_nosimd_internal.wasm':'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm/vision_wasm_nosimd_internal.wasm',
 'vendor/mediapipe-LICENSE':'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/LICENSE',
 'models/pose_landmarker_full.task':'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
}
failed=[]
for name,url in assets.items():
 target=root/name;target.parent.mkdir(parents=True,exist_ok=True)
 try:
  print('Downloading',name,flush=True)
  with urlopen(url,timeout=45) as response: data=response.read()
  if not data: raise ValueError('Empty response')
  temp=target.with_suffix(target.suffix+'.part');temp.write_bytes(data);temp.replace(target)
 except Exception as e: failed.append(name);print('  Failed:',e)
if failed: print('Incomplete asset setup:',', '.join(failed));sys.exit(1)
(root/'vendor'/'ready.json').write_text('{"offlineAssets":true}')
print('Downloads complete. Restart PostureVision and test camera with internet disconnected.')
