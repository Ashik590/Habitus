from io import BytesIO
import unittest

from PIL import Image

from app.core.uploads import optimize_profile_picture


class ProfilePictureTests(unittest.TestCase):
    def test_large_photo_becomes_square_webp(self):
        with Image.new("RGB", (900, 600), "navy") as original, BytesIO() as upload:
            original.save(upload, format="JPEG")
            optimized = optimize_profile_picture(upload.getvalue())

        with Image.open(BytesIO(optimized)) as avatar:
            self.assertEqual(avatar.format, "WEBP")
            self.assertEqual(avatar.size, (256, 256))

    def test_small_transparent_photo_preserves_size_and_alpha(self):
        with Image.new("RGBA", (40, 40), (0, 0, 0, 0)) as original, BytesIO() as upload:
            original.save(upload, format="PNG")
            optimized = optimize_profile_picture(upload.getvalue())

        with Image.open(BytesIO(optimized)) as avatar:
            self.assertEqual(avatar.size, (40, 40))
            self.assertEqual(avatar.getpixel((0, 0))[-1], 0)

    def test_corrupt_jpeg_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "Choose a valid"):
            optimize_profile_picture(b"\xff\xd8\xffinvalid")
