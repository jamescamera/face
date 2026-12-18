# Copyright 2026 Google LLC
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     https://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

r"""Fits a 3D GNM Head to a video with Fitter (FirstOrderFitter).

Modified from gnm/prediction/examples/fit_gnm_to_video.py in google/gnm:
uses IterativeDetector for faster tracking of a clear portrait, and saves the
fitted identity, expression, rotations and translation to <output>.npz,
with the solved camera and every mesh vertex projected into every frame.

Example usage:
  python gnm/prediction/examples/fit_gnm_to_video.py \
    --input=video/set_01/clip_01.mp4 \
    --output=fit.mp4
"""

from collections.abc import Sequence
import math

from absl import app
from absl import flags
from absl import logging
from etils import epath
from gnm.prediction import gnm_loader
from gnm.prediction.fitter import collection as collection_module
from gnm.prediction.fitter import first_order_fitter
from gnm.prediction.fitter import forward
from gnm.prediction.fitter import parameters as parameters_module
from gnm.prediction.fitter import sample_data_loader
from gnm.prediction.fitter.losses import face_losses
from gnm.prediction.fitter.processors import box as box_processor
from gnm.prediction.fitter.processors import gmr as gmr_processor
from gnm.prediction.fitter.processors import intrinsics
from gnm.prediction.fitter.processors import landmark_weights
from gnm.prediction.fitter.processors import landmarks as landmarks_processor
from gnm.prediction.fitter.processors import pipeline as pipeline_module
from gnm.prediction.fitter.processors import pnp_initializer
from gnm.prediction.fitter.scenarios import collection_builder
from gnm.prediction.fitter.scenarios import presets
from gnm.prediction.fitter.scenarios import scenario
from gnm.prediction.fitter.visualization import gnm_mesh
from gnm.prediction.models import catalog
from gnm.prediction.predictors import gmr
from gnm.prediction.predictors import landmarks
from gnm.prediction.predictors.detectors import iterative_detector
from gnm.prediction.predictors.trackers import landmark_tracker
from gnm.shape import gnm_jax
from gnm.shape import gnm_numpy
import mediapy as media
import numpy as np

_DEFAULT_INPUT = 'video/set_01/clip_01.mp4'
_DEFAULT_OUTPUT = 'fit.mp4'
_DEFAULT_FPS = 25.0
_SUPPORTED_VIDEO_EXTENSIONS: frozenset[str] = frozenset(
    {'.avi', '.mkv', '.mov', '.mp4'}
)

_INPUT = flags.DEFINE_string(
    'input',
    _DEFAULT_INPUT,
    'Path to a video file or a sample name.',
)
_OUTPUT = flags.DEFINE_string(
    'output',
    _DEFAULT_OUTPUT,
    'Output path for the fitted GNM Head mesh overlay video.',
)
_LANDMARK_PRESET = flags.DEFINE_enum(
    'landmark_preset',
    catalog.LandmarkModelPreset.VIT_LARGE.value,
    [preset.value for preset in catalog.LandmarkModelPreset],
    'GLR (LandmarkModel) preset to load.',
)
_GMR_PRESET = flags.DEFINE_enum(
    'gmr_preset',
    catalog.GMRModelPreset.VIT_LARGE.value,
    [preset.value for preset in catalog.GMRModelPreset],
    'GMR (GMRModel) preset to load.',
)
_MAX_FRAMES = flags.DEFINE_integer(
    'max_frames',
    None,
    'Optional cap on the number of video frames to read.',
)
_FPS = flags.DEFINE_float(
    'fps',
    _DEFAULT_FPS,
    'Frame rate in frames per second for the output video.',
)


def main(argv: Sequence[str]) -> None:
  """Fits a 3D GNM Head to a video using the default Fitter preset."""
  if len(argv) > 1:
    raise app.UsageError('Too many command-line arguments.')
  input_value = _INPUT.value
  if not input_value or input_value != input_value.strip():
    raise ValueError(
        '--input must be a non-empty file path or sample name without leading'
        f' or trailing whitespace, got {input_value!r}.'
    )
  input_path = epath.Path(input_value)
  if input_value.endswith(('/', '\\')) or (
      input_path.exists() and input_path.is_dir()
  ):
    raise ValueError(
        '--input must be a file path or sample name, got directory'
        f' {input_value!r}.'
    )
  output_value = _OUTPUT.value
  if not output_value or output_value != output_value.strip():
    raise ValueError(
        '--output must be a non-empty file path without leading or trailing'
        f' whitespace, got {output_value!r}.'
    )
  output_path = epath.Path(output_value)
  if output_value.endswith(('/', '\\')) or (
      output_path.exists() and output_path.is_dir()
  ):
    raise ValueError(
        f'--output must be a file path, got directory {output_value!r}.'
    )
  if output_path.suffix.lower() not in _SUPPORTED_VIDEO_EXTENSIONS:
    supported = ', '.join(sorted(_SUPPORTED_VIDEO_EXTENSIONS))
    raise ValueError(
        f'--output must use a supported video extension ({supported}), got'
        f' {output_value!r}.'
    )
  for ancestor in output_path.parents:
    if ancestor.exists():
      if not ancestor.is_dir():
        raise ValueError(
            f'--output parent path is not a directory: {str(ancestor)!r}'
            f' (from {output_value!r}).'
        )
      break
  if _MAX_FRAMES.value is not None and _MAX_FRAMES.value <= 0:
    raise ValueError(f'--max_frames must be positive, got {_MAX_FRAMES.value}.')
  if not math.isfinite(_FPS.value) or _FPS.value <= 0.0:
    raise ValueError(f'--fps must be finite and positive, got {_FPS.value}.')

  # 1. Load video frames.
  sample = sample_data_loader.load_sample(
      input_value, max_frames=_MAX_FRAMES.value
  )
  if sample.scenario != scenario.Scenario.SINGLE_PERSON_VIDEO:
    raise ValueError(
        f'Expected a video input, got scenario {sample.scenario.value!r}.'
    )
  num_frames, height, width = sample.images.shape[:3]
  logging.info(
      'Loaded %d video frames (width=%d, height=%d).',
      num_frames,
      width,
      height,
  )

  # 2. Load GLR, GMR, and GNM Head models.
  logging.info(
      'Loading GLR (%r), GMR (%r), and GNM Head models...',
      _LANDMARK_PRESET.value,
      _GMR_PRESET.value,
  )
  landmark_model = landmarks.LandmarkModel.from_remote(
      version=gnm_numpy.GNMMajorVersion.V4,
      variant=gnm_numpy.GNMVariant.HEAD,
      preset=catalog.LandmarkModelPreset(_LANDMARK_PRESET.value),
  )
  gmr_model = gmr.GMRModel.from_remote(
      version=gnm_numpy.GNMMajorVersion.V4,
      variant=gnm_numpy.GNMVariant.HEAD,
      preset=catalog.GMRModelPreset(_GMR_PRESET.value),
      signature='inference_with_camera_to_image',
  )
  gnm_np = gnm_loader.load_gnm_from_remote(
      gnm_numpy.GNM,
      version=gnm_numpy.GNMMajorVersion.V4,
      variant=gnm_numpy.GNMVariant.HEAD,
  )
  gnm_jnp = gnm_jax.GNM.from_gnm(gnm_np)

  # 3. Build and run the default video fitting pipeline.
  detector = iterative_detector.IterativeDetector(model=landmark_model)
  tracker = landmark_tracker.LandmarkTracker(
      model=landmark_model,
      detector=detector,
      verbose=True,
  )
  builder = collection_builder.CollectionBuilder.from_scenario(
      scenario.Scenario.SINGLE_PERSON_VIDEO,
      gnm_np=gnm_np,
      image_processor=sample.image_processor,
  )
  fitter = first_order_fitter.FirstOrderFitter(
      stages=presets.video_preset(),
      forward_fn=lambda parameters, collection: (
          forward.landmark_fitting_forward(
              gnm_jnp=gnm_jnp,
              parameters=parameters,
              collection=collection,
          )
      ),
      losses=face_losses.build_face_loss(gnm_np=gnm_np),
      verbose=True,
  )
  pipeline = pipeline_module.ProcessorPipeline(
      processors=(
          # builder.processors[0] loads the video frames first.
          builder.processors[0],
          box_processor.DetectorTrackerBoxProcessor(tracker=tracker),
          landmarks_processor.DenseLandmarksProcessor(
              model=landmark_model, refinement_steps=1
          ),
          # *builder.processors[1:] seeds default GNM and camera parameters.
          *builder.processors[1:],
          landmark_weights.OutOfFrameWeightsProcessor(),
          intrinsics.IntrinsicsFromImageSizeProcessor(),
          gmr_processor.GMRProcessor(model=gmr_model, gnm_np=gnm_np),
          pnp_initializer.GNMPnPInitializer(gnm_np=gnm_np),
          fitter,
      )
  )
  logging.info('Running video GNM Head fitting...')
  observations, fitted_parameters = pipeline.process(
      collection_module.Collection(),
      parameters_module.FittingParameters(),
  )

  gp = fitted_parameters.gnm
  cam = fitted_parameters.camera
  extra = {}
  try:
    # Project every mesh vertex into every frame, for texture projection.
    fwd = forward.landmark_fitting_forward(
        gnm_jnp=gnm_jnp, parameters=fitted_parameters, collection=observations)
    verts = fwd.gnm_output.vertices
    extra['vertices_world'] = np.asarray(verts)
    extra['vertices_2d'] = np.asarray(fwd.camera.project(verts))
    for name in ('rotation', 'position', 'focal_length', 'principal_point',
                 'image_size'):
      extra['camera_' + name] = np.asarray(getattr(cam, name).value)
  except Exception:  # pylint: disable=broad-except
    logging.exception('Could not export projections; saving parameters only.')
  np.savez(
      str(output_path.with_suffix('.npz')),
      identity=np.asarray(gp.identity.value),
      expression=np.asarray(gp.expression.value),
      rotations=np.asarray(gp.rotations.value),
      translation=np.asarray(gp.translation.value),
      **extra,
  )
  for k, v in extra.items():
    print(k, v.shape, flush=True)
  print('Saved parameters to', output_path.with_suffix('.npz'), flush=True)
  # The Mitsuba overlay render is skipped: on a CPU-only machine it can run out
  # of memory after a long fit. Use fit_gnm_to_video.py for an overlay video.


if __name__ == '__main__':
  app.run(main)
