import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from rea_video import editor


class EditorTests(unittest.TestCase):

    def test_format_presets_cover_shorts_and_long_video(self) -> None:
        self.assertEqual("9:16", editor.normalize_format("shorts"))
        self.assertEqual("16:9", editor.normalize_format("long"))
        self.assertEqual((1080, 1920), editor.target_dimensions("9:16", draft=False))
        self.assertEqual((480, 854), editor.target_dimensions("9:16", draft=True))
        self.assertEqual((1920, 1080), editor.target_dimensions("16:9", draft=False))
        self.assertEqual((854, 480), editor.target_dimensions("16:9", draft=True))
        self.assertEqual((1080, 1080), editor.target_dimensions("1:1", draft=False))

    def test_compute_speech_segments_trims_silences_with_padding(self) -> None:
        segs = editor.compute_speech_segments(
            total_duration=10.0,
            silences=[(2.0, 4.0), (7.5, 9.0)],
            pad_s=0.1,
            min_segment_s=0.3,
        )
        self.assertEqual([(0.0, 2.1), (3.9, 7.6), (8.9, 10.0)], segs)

    def test_create_plan_enforces_clean_frames_and_voice_profile(self) -> None:
        plan = editor.create_edit_plan(
            sources=["/tmp/clip_a.mp4", "/tmp/clip_b.mp4"],
            fmt="16:9",
            title="Long Demo",
            goal="Make a 16:9 Hindi documentary",
            probe_inputs=False,
        )
        self.assertEqual("16:9", plan["format"])
        self.assertEqual(1920, plan["width"])
        self.assertEqual(1080, plan["height"])
        self.assertTrue(plan["clean_frames"])
        self.assertFalse(plan["burn_subtitles"])
        self.assertEqual(2, len(plan["scenes"]))
        self.assertEqual(editor.DEFAULT_CLONED_VOICE_SAMPLE, plan["voiceover_sample_path"])

    def test_mutate_plan_supports_switching_to_shorts_and_updating_scene(self) -> None:
        plan = editor.create_edit_plan(["/tmp/clip1.mp4"], fmt="16:9", probe_inputs=False)
        editor.mutate_plan(plan, {
            "action": "update_scene",
            "scene_index": 1,
            "trim_start": 1.2,
            "trim_end": 4.8,
            "speed": 1.15,
            "format": "9:16",
        })
        self.assertEqual("9:16", plan["format"])
        self.assertEqual(1080, plan["width"])
        self.assertEqual(1920, plan["height"])
        sc = plan["scenes"][0]
        self.assertEqual(1.2, sc["trim_start"])
        self.assertEqual(4.8, sc["trim_end"])
        self.assertEqual(1.15, sc["speed"])

    def test_filter_chain_builds_blur_pad_and_clean_crop_without_subtitles(self) -> None:
        crop_filter = editor.build_video_filter_chain({"crop_mode": "crop", "zoom": 1.1}, 1080, 1920, fps=30, effective_speed=1.2)
        self.assertIn("scale=1188:2112:force_original_aspect_ratio=increase,crop=1080:1920", crop_filter)
        self.assertNotIn("drawtext", crop_filter)
        self.assertNotIn("subtitles", crop_filter)

        blur_filter = editor.build_video_filter_chain({"crop_mode": "blur_pad"}, 1920, 1080, fps=30)
        self.assertIn("boxblur=20:5", blur_filter)
        self.assertIn("overlay=(W-w)/2:(H-h)/2", blur_filter)

    def test_atempo_chain_handles_wide_speed_range(self) -> None:
        self.assertEqual("", editor.build_atempo_chain(1.0))
        self.assertEqual("atempo=2.0,atempo=1.2500", editor.build_atempo_chain(2.5))
        self.assertEqual("atempo=0.5,atempo=0.6000", editor.build_atempo_chain(0.3))

    def test_scene_cache_key_changes_only_when_scene_spec_changes(self) -> None:
        s1 = {"source": "/tmp/a.mp4", "trim_start": 0.0, "trim_end": 4.0, "speed": 1.0}
        k1 = editor.scene_cache_key(s1, 1080, 1920, 30)
        k2 = editor.scene_cache_key(dict(s1), 1080, 1920, 30)
        s3 = dict(s1, trim_end=3.5)
        k3 = editor.scene_cache_key(s3, 1080, 1920, 30)
        self.assertEqual(k1, k2)
        self.assertNotEqual(k1, k3)


if __name__ == "__main__":
    unittest.main()
