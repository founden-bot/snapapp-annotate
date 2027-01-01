# streamlit-pdf-redaction

Permanent client-side PDF redaction and automatic PII detection component for Streamlit.

Unlike black boxes drawn with PDF libraries that leave selectable text and `/Author` metadata hidden underneath, `streamlit-pdf-redaction` renders pages locally in the user's browser, permanently burns redactions into pixels, strips all `/Font`, `BT`/`ET` text streams, `/Annots`, `/Info` metadata, XMP, and JPEG EXIF headers, and verifies **0 leaks** before returning clean PDF bytes to Python.

- **Auto-find PII across every page:** One click locates emails, US SSNs, Luhn-validated payment cards, phone numbers, ISO 13616 Mod-97 IBANs, or custom search text.
- **Zero-leak verification built in:** Every `PdfRedactionResult` exposes `.clean`, `.text_streams_found`, `.metadata_fields_found`, and `.verification`.
- **Two drop-in modes:** Pass bytes from `st.file_uploader(...)`, a `Path`, or pass `pdf=None` to let users drop a PDF directly into the browser component so the unredacted file never touches your Python server at all.
- **Compatible with Streamlit 1.20 through 1.69+:** Zero build step and zero server-side PDF dependencies.

Live demo and documentation: [https://snapapp.im/annotate/streamlit-pdf](https://snapapp.im/annotate/streamlit-pdf)

## Install

```bash
pip install streamlit-pdf-redaction
```

## Quick start (zero-upload browser mode)

Pass `pdf=None` so users pick or drop a PDF straight in their browser. Your Streamlit server only ever receives the clean, verified, redacted PDF bytes after the user clicks **Export Clean PDF**:

```python
import streamlit as st
from streamlit_pdf_redaction import pdf_redaction_editor

st.title("Redacted Document Intake")

result = pdf_redaction_editor(
    auto_detect_pii=True,
    dpi=150,
    key="intake_redactor",
)

if result and result.clean:
    st.success(
        f"Verified 0 leaks: {result.page_count} pages, "
        f"{result.redaction_count} redactions."
    )
    st.download_button(
        "Download clean PDF",
        data=result.pdf_bytes,
        file_name=result.file_name,
        mime="application/pdf",
    )
```

## Using with `st.file_uploader`

```python
import streamlit as st
from streamlit_pdf_redaction import pdf_redaction_editor

uploaded = st.file_uploader("Choose a PDF", type=["pdf"])

if uploaded is not None:
    result = pdf_redaction_editor(
        uploaded,
        auto_detect_pii=True,
        pii_kinds=("email", "ssn", "card", "phone", "iban"),
        dpi=200,
        key="uploader_redactor",
    )
    if result:
        st.write(result.verification)
        st.download_button(
            "Download redacted PDF",
            data=result.pdf_bytes,
            file_name=result.file_name,
            mime="application/pdf",
        )
```

## Self-hosted PDF.js (Strict CSP / Air-gapped)

By default, `pdfjs-dist` ESM is loaded on demand from jsDelivr when a PDF opens. For air-gapped or strict Content-Security-Policy deployments, serve `pdf.min.mjs` and `pdf.worker.min.mjs` from your static directory and pass both URLs:

```python
result = pdf_redaction_editor(
    uploaded,
    pdfjs_src="/app/static/pdf.min.mjs",
    worker_src="/app/static/pdf.worker.min.mjs",
)
```

## Remove the SnapApp corner badge

Free to use in private and commercial Streamlit apps with a small **SnapApp** badge inside the editor. Exported PDFs are never watermarked.

To remove the badge, set your one-time SnapApp Annotate license key (`$199` one product, `$499` all your products, `$1,490` tools for developers; paid once, verified offline):

```bash
export SNAPAPP_ANNOTATE_KEY="SA1...."
```

Or pass `license_key=st.secrets["SNAPAPP_ANNOTATE_KEY"]` directly to `pdf_redaction_editor(...)`.

Licenses and docs: [https://snapapp.im/annotate/streamlit-pdf#license](https://snapapp.im/annotate/streamlit-pdf#license)
