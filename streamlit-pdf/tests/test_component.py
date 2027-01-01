from __future__ import annotations

import base64
import io
from pathlib import Path
from unittest.mock import patch

import pytest

from streamlit_pdf_redaction import (
    ALL_PII_KINDS,
    ALL_TOOLS,
    PdfRedactionResult,
    __version__,
    pdf_redaction_editor,
)
from streamlit_pdf_redaction.component import _encode_pdf


SAMPLE_PDF = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n"


class _FakeUploadedFile:
    def __init__(self, data: bytes, name: str = "intake-form.pdf") -> None:
        self._data = data
        self.name = name

    def getvalue(self) -> bytes:
        return self._data


def test_version_and_constants() -> None:
    assert __version__ == "1.0.0"
    assert "email" in ALL_PII_KINDS
    assert "iban" in ALL_PII_KINDS
    assert "redact-black" in ALL_TOOLS
    assert "mosaic" in ALL_TOOLS


def test_encode_pdf_variants(tmp_path: Path) -> None:
    assert _encode_pdf(None) == (None, "none", None)

    url, key, name = _encode_pdf(SAMPLE_PDF)
    assert url is not None and url.startswith("data:application/pdf;base64,")
    assert len(key) == 16
    assert name is None

    pdf_file = tmp_path / "patient.pdf"
    pdf_file.write_bytes(SAMPLE_PDF)
    url2, key2, name2 = _encode_pdf(pdf_file)
    assert url2 == url
    assert key2 == key
    assert name2 == "patient.pdf"

    uploaded = _FakeUploadedFile(SAMPLE_PDF, name="claim-42.pdf")
    url3, key3, name3 = _encode_pdf(uploaded)
    assert url3 == url
    assert key3 == key
    assert name3 == "claim-42.pdf"

    buf = io.BytesIO(SAMPLE_PDF)
    url4, key4, name4 = _encode_pdf(buf)
    assert url4 == url
    assert key4 == key
    assert buf.tell() == 0
    assert name4 is None


def test_result_dataclass_decodes_pdf_bytes() -> None:
    b64 = base64.b64encode(SAMPLE_PDF).decode("ascii")
    res = PdfRedactionResult(
        data_url=f"data:application/pdf;base64,{b64}",
        file_name="patient-redacted.pdf",
        page_count=2,
        redaction_count=5,
        annotation_count=1,
        dpi=200,
        verification={
            "clean": True,
            "pageCount": 2,
            "textStreamsFound": 0,
            "fontObjectsFound": 0,
            "annotationsFound": 0,
            "metadataFieldsFound": [],
        },
        save_id="abc123",
    )
    assert res.pdf_bytes == SAMPLE_PDF
    assert res.bytes == SAMPLE_PDF
    assert res.clean is True
    assert res.text_streams_found == 0
    assert res.metadata_fields_found == []


def test_component_invokes_and_parses_save(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SNAPAPP_ANNOTATE_KEY", "SA1.testpayload.testsig")
    b64 = base64.b64encode(SAMPLE_PDF).decode("ascii")
    captured: dict[str, object] = {}

    def fake_component(**kwargs: object) -> dict[str, object]:
        captured.update(kwargs)
        return {
            "action": "save",
            "saveId": "save-1",
            "dataUrl": f"data:application/pdf;base64,{b64}",
            "fileName": "claim-42-redacted.pdf",
            "pageCount": 1,
            "redactionCount": 5,
            "annotationCount": 0,
            "dpi": 200,
            "verification": {
                "clean": True,
                "textStreamsFound": 0,
                "metadataFieldsFound": [],
            },
        }

    with patch("streamlit_pdf_redaction.component._component_func", side_effect=fake_component):
        result = pdf_redaction_editor(
            _FakeUploadedFile(SAMPLE_PDF, name="claim-42.pdf"),
            auto_detect_pii=True,
            pii_kinds=("email", "ssn"),
            dpi=200,
            pdfjs_src="/static/pdf.min.mjs",
            worker_src="/static/pdf.worker.min.mjs",
            key="test_editor",
        )

    assert result is not None
    assert result.clean is True
    assert result.pdf_bytes == SAMPLE_PDF
    assert result.file_name == "claim-42-redacted.pdf"
    assert result.redaction_count == 5
    opts = captured["options"]
    assert isinstance(opts, dict)
    assert opts["licenseKey"] == "SA1.testpayload.testsig"
    assert opts["fileName"] == "claim-42.pdf"
    assert opts["dpi"] == 200
    assert opts["piiKinds"] == ["email", "ssn"]
    assert opts["workerSrc"] == "/static/pdf.worker.min.mjs"
    assert captured["pdfjsSrc"] == "/static/pdf.min.mjs"


def test_component_returns_none_on_cancel_or_idle() -> None:
    with patch("streamlit_pdf_redaction.component._component_func", return_value={"action": "cancel"}):
        assert pdf_redaction_editor(SAMPLE_PDF) is None
    with patch("streamlit_pdf_redaction.component._component_func", return_value=None):
        assert pdf_redaction_editor(None) is None


def test_validation_errors() -> None:
    with pytest.raises(ValueError, match="Unknown pii_kinds"):
        pdf_redaction_editor(SAMPLE_PDF, pii_kinds=("passport",))
    with pytest.raises(ValueError, match="Unknown initial_tool"):
        pdf_redaction_editor(SAMPLE_PDF, initial_tool="laser")
    with pytest.raises(ValueError, match="dpi"):
        pdf_redaction_editor(SAMPLE_PDF, dpi=999)
    with pytest.raises(ValueError, match="theme"):
        pdf_redaction_editor(SAMPLE_PDF, theme="neon")
    with pytest.raises(FileNotFoundError):
        pdf_redaction_editor("nonexistent/does-not-exist-file.pdf")
    with pytest.raises(FileNotFoundError):
        pdf_redaction_editor(Path("/nonexistent/does-not-exist-file.pdf"))
    url_rel, _, name_rel = _encode_pdf("/app/static/sample.pdf")
    assert url_rel == "/app/static/sample.pdf"
    assert name_rel == "sample.pdf"
