"""The frame: decoded here, checked here, and handed on as PNG in memory. Nothing is written to disk.

THE COVER IS CHECKED AGAIN. The client says `default_masked`. This looks: outside the regions the manifest
says are shown, every decoded pixel has to be black. A client that sent a raw screenshot is refused by the
service it sent it to.
"""

from __future__ import annotations

from io import BytesIO

from PIL import Image, ImageDraw

from .contract import MAX_PIXELS, Manifest, Refused

Image.MAX_IMAGE_PIXELS = MAX_PIXELS
# Held equal to `WEBP_MASK_TOLERANCE` and `LABEL_BLEED_PX` in packages/privacy by a test on that side.
MASK_TOLERANCE = 8
LABEL_BLEED_PX = 16


def open_covered(webp: bytes, manifest: Manifest) -> Image.Image:
    size = (manifest.capture.w, manifest.capture.h)
    try:
        with Image.open(BytesIO(webp), formats=["WEBP"]) as source:
            # The header is read first. Nothing is decoded until its size is the one declared.
            if source.size != size or getattr(source, "n_frames", 1) != 1:
                raise Refused(422, "FRAME_NOT_AS_DECLARED")
            # A profile, EXIF or XMP is a place text could travel. The client takes them out.
            if any(source.info.get(k) for k in ("icc_profile", "exif", "xmp")):
                raise Refused(422, "FRAME_NOT_AS_DECLARED")
            if "A" in source.getbands() and source.getchannel("A").getextrema()[0] != 255:
                raise Refused(422, "FRAME_NOT_AS_DECLARED")
            image = Image.new("RGB", size)
            image.paste(source.convert("RGB"))
    except Refused:
        raise
    except Exception:
        raise Refused(422, "FRAME_UNREADABLE") from None
    if not _is_covered(image, manifest):
        raise Refused(422, "FRAME_NOT_COVERED")
    return image


def _is_covered(image: Image.Image, manifest: Manifest) -> bool:
    rest = image.copy()
    draw = ImageDraw.Draw(rest)
    scale = manifest.capture.scale_to_css
    for reveal in manifest.reveals:
        x, y, w, h = (v / scale for v in reveal.bbox)
        draw.rectangle((x - LABEL_BLEED_PX, y - LABEL_BLEED_PX, x + w + LABEL_BLEED_PX, y + h + LABEL_BLEED_PX), fill=0)
    return max(high for _, high in rest.getextrema()) <= MASK_TOLERANCE


def as_png(image: Image.Image) -> bytes:
    out = BytesIO()
    image.save(out, "PNG")
    return out.getvalue()
