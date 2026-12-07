# Rexon Cloud API Guide (`cloud.rexonspace.in`)

Programmatic REST API documentation for uploading public or private files to Cloudflare R2, generating direct short links (`https://cloud.rexonspace.in/<slug>`), listing and filtering stored files, managing file metadata, and downloading private files using API keys.

---

## Table of Contents

1. [Base URL](#base-url)
2. [Authentication & API Keys](#authentication--api-keys)
3. [Quick Start (`curl`)](#quick-start-curl)
4. [Upload Files (`POST /api/v1/upload`)](#upload-files-post-apiv1upload)
5. [Large File Direct-to-R2 Upload (`presign` + `complete`)](#large-file-direct-to-r2-upload-presign--complete)
6. [List Files & Direct Links (`GET /api/v1/files`)](#list-files--direct-links-get-apiv1files)
7. [Get File Details (`GET /api/v1/files/:idOrSlug`)](#get-file-details-get-apiv1filesidorslug)
8. [Update Visibility, Filename, or Slug (`PATCH /api/v1/files/:idOrSlug`)](#update-visibility-filename-or-slug-patch-apiv1filesidorslug)
9. [Delete a File (`DELETE /api/v1/files/:idOrSlug`)](#delete-a-file-delete-apiv1filesidorslug)
10. [Direct File Access (`GET /:slug` & `HEAD /:slug`)](#direct-file-access-get-slug--head-slug)
11. [Code Examples (JavaScript & Python)](#code-examples-javascript--python)
12. [Error Responses](#error-responses)

---

## Base URL

- **Production:** `https://cloud.rexonspace.in`
- **Local Development:** `http://localhost:3000`

All `/api/v1/*` endpoints return JSON (`application/json`).

---

## Authentication & API Keys

### Creating an API Key

1. Sign in to `https://cloud.rexonspace.in`.
2. Click **API Keys** in the top navigation bar.
3. Enter a descriptive **Key name** (1–80 characters, e.g. `Backup Script`) and an optional **expiration in days** (`1`–`3650`, or leave blank for non-expiring).
4. Click **Create** and copy the generated key immediately (`rc_live_...`). Keys are stored hashed on the server and are only shown once at creation time.

### Sending Your API Key

Pass your API key on every request using **either** header:

```http
Authorization: Bearer rc_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

or:

```http
X-API-Key: rc_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

> **Security Notes:**
> - Keep API keys secret (do not commit them to git or expose them in client-side browser code).
> - If a user account is disabled by an administrator, all API keys belonging to that account immediately stop working.
> - You can revoke any key anytime from **API Keys** in the web UI.

---

## Quick Start (`curl`)

```bash
export REXON_API_KEY="rc_live_your_key_here"
export REXON_URL="https://cloud.rexonspace.in"

# 1. Upload a PUBLIC file and get its direct link
curl -X POST "$REXON_URL/api/v1/upload" \
  -H "Authorization: Bearer $REXON_API_KEY" \
  -F "file=@./image.png" \
  -F "visibility=public"

# 2. Upload a PRIVATE file with a custom slug
curl -X POST "$REXON_URL/api/v1/upload" \
  -H "Authorization: Bearer $REXON_API_KEY" \
  -F "file=@./secret.pdf" \
  -F "visibility=private" \
  -F "slug=q4-report"

# 3. List all your files (public + private) with direct links
curl -H "Authorization: Bearer $REXON_API_KEY" \
  "$REXON_URL/api/v1/files"
```

---

## Upload Files (`POST /api/v1/upload`)

Uploads a file up to **100 MB** in a single `multipart/form-data` request and returns its metadata and direct link. (For files larger than 100 MB, use the [Large File Direct-to-R2 Upload](#large-file-direct-to-r2-upload-presign--complete) flow.)

### Request

- **Method & Path:** `POST /api/v1/upload`
- **Content-Type:** `multipart/form-data`

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `file` | File | Yes | — | File binary to upload (`<= 100 MB`). |
| `visibility` | String | No | `"private"` | `"public"` or `"private"`. |
| `isPublic` | Boolean / String | No | `"false"` | Alternative to `visibility` (`"true"`, `"false"`, `"1"`, `"0"`). `visibility` takes precedence if both are sent. |
| `slug` (or `customSlug`) | String | No | Random 10-char slug | Custom short link slug (`3`–`64` chars, `[a-zA-Z0-9_-]`, cannot match reserved app paths like `login`, `admin`, `api`, `dashboard`). |
| `filename` | String | No | Uploaded file's name | Override stored display filename (max 255 chars). |

### Example Request

```bash
curl -X POST "https://cloud.rexonspace.in/api/v1/upload" \
  -H "Authorization: Bearer rc_live_your_key_here" \
  -F "file=@./diagram.png" \
  -F "visibility=public" \
  -F "slug=arch-v2"
```

### Example Response (`201 Created`)

```json
{
  "file": {
    "id": "cm4x9abc0001...",
    "slug": "arch-v2",
    "filename": "diagram.png",
    "mimeType": "image/png",
    "size": 248190,
    "isPublic": true,
    "visibility": "public",
    "downloads": 0,
    "url": "https://cloud.rexonspace.in/arch-v2",
    "downloadUrl": "https://cloud.rexonspace.in/arch-v2?download=1",
    "createdAt": "2026-12-07T04:00:00.000Z",
    "updatedAt": "2026-12-07T04:00:00.000Z"
  }
}
```

---

## Large File Direct-to-R2 Upload (`presign` + `complete`)

For files over **100 MB** (or to avoid routing file bytes through the Next.js server), upload directly to Cloudflare R2 in 3 steps:

### Step 1: Request a Presigned PUT URL

`POST /api/v1/upload/presign` (`application/json`)

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `filename` | String | Yes | — | File name. |
| `contentType` | String | No | `"application/octet-stream"` | MIME type (must match the `Content-Type` header used in Step 2). |
| `size` | Number | No | `0` | Expected size in bytes. |
| `visibility` | String | No | `"private"` | `"public"` or `"private"`. |
| `isPublic` | Boolean | No | `false` | Alternative boolean visibility flag. |
| `slug` (or `customSlug`) | String | No | Random 10-char slug | Optional custom short-link slug. |

**Response (`200 OK`):**

```json
{
  "uploadUrl": "https://<account>.r2.cloudflarestorage.com/...",
  "method": "PUT",
  "headers": {
    "Content-Type": "video/mp4"
  },
  "r2Key": "uploads/userId/uuid-demo.mp4",
  "slug": "k9Pm3xQ7vL",
  "filename": "demo.mp4",
  "contentType": "video/mp4",
  "size": 524288000,
  "isPublic": false,
  "visibility": "private",
  "completeEndpoint": "https://cloud.rexonspace.in/api/v1/upload/complete"
}
```

### Step 2: Upload Directly to R2

Send a `PUT` request to `uploadUrl` with the raw file bytes and the exact `Content-Type` returned in Step 1 (no `Authorization` header on the R2 presigned URL):

```bash
curl -X PUT "$UPLOAD_URL" \
  -H "Content-Type: video/mp4" \
  --upload-file "./demo.mp4"
```

### Step 3: Finalize & Register the Link

`POST /api/v1/upload/complete` (`application/json`)

```json
{
  "r2Key": "uploads/userId/uuid-demo.mp4",
  "slug": "k9Pm3xQ7vL",
  "filename": "demo.mp4",
  "mimeType": "video/mp4",
  "size": 524288000,
  "visibility": "private"
}
```

**Response (`201 Created`):**

Returns the `{ "file": { ... } }` object containing `url` and `downloadUrl`.

---

## List Files & Direct Links (`GET /api/v1/files`)

Lists files owned by the API key's user, along with direct links, summary counts, and pagination.

### Query Parameters

| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `visibility` | String | `"all"` | Filter by `"all"`, `"public"`, or `"private"`. |
| `q` | String | `""` | Search substring matching `filename` or `slug`. |
| `limit` | Number | `50` | Page size (`1`–`100`). |
| `offset` | Number | `0` | Number of items to skip. |
| `scope` | String | — | **Admin only:** pass `scope=all` to list files across all users (includes `owner` object on each file). |

### Examples

```bash
# List ALL files (both public and private)
curl -H "Authorization: Bearer $REXON_API_KEY" \
  "https://cloud.rexonspace.in/api/v1/files"

# List ONLY public files
curl -H "Authorization: Bearer $REXON_API_KEY" \
  "https://cloud.rexonspace.in/api/v1/files?visibility=public"

# List ONLY private files matching "invoice"
curl -H "Authorization: Bearer $REXON_API_KEY" \
  "https://cloud.rexonspace.in/api/v1/files?visibility=private&q=invoice"
```

### Example Response (`200 OK`)

```json
{
  "files": [
    {
      "id": "cm4x9abc0001...",
      "slug": "arch-v2",
      "filename": "diagram.png",
      "mimeType": "image/png",
      "size": 248190,
      "isPublic": true,
      "visibility": "public",
      "downloads": 4,
      "url": "https://cloud.rexonspace.in/arch-v2",
      "downloadUrl": "https://cloud.rexonspace.in/arch-v2?download=1",
      "createdAt": "2026-12-07T04:00:00.000Z",
      "updatedAt": "2026-12-07T04:00:00.000Z"
    },
    {
      "id": "cm4x9def0002...",
      "slug": "q4-report",
      "filename": "secret.pdf",
      "mimeType": "application/pdf",
      "size": 912040,
      "isPublic": false,
      "visibility": "private",
      "downloads": 1,
      "url": "https://cloud.rexonspace.in/q4-report",
      "downloadUrl": "https://cloud.rexonspace.in/q4-report?download=1",
      "createdAt": "2026-12-07T04:02:10.000Z",
      "updatedAt": "2026-12-07T04:02:10.000Z"
    }
  ],
  "summary": {
    "totalCount": 2,
    "publicCount": 1,
    "privateCount": 1,
    "totalBytes": 1160230
  },
  "pagination": {
    "limit": 50,
    "offset": 0,
    "matchedCount": 2,
    "hasMore": false
  }
}
```

---

## Get File Details (`GET /api/v1/files/:idOrSlug`)

Retrieve metadata and direct links for a single file by either its database `id` or its short-link `slug`.

```bash
curl -H "Authorization: Bearer $REXON_API_KEY" \
  "https://cloud.rexonspace.in/api/v1/files/arch-v2"
```

---

## Update Visibility, Filename, or Slug (`PATCH /api/v1/files/:idOrSlug`)

Toggle a file between **public** and **private**, rename it, or change its short-link slug.

### Request Body (`application/json`)

All fields are optional — send only what you want to change:

| Field | Type | Description |
| --- | --- | --- |
| `visibility` | String | `"public"` or `"private"`. |
| `isPublic` | Boolean | `true` or `false`. |
| `filename` | String | New display filename (max 255 chars). |
| `slug` | String | New custom slug (`3`–`64` chars, `[a-zA-Z0-9_-]`). |

### Examples

```bash
# Make a private file public
curl -X PATCH "https://cloud.rexonspace.in/api/v1/files/q4-report" \
  -H "Authorization: Bearer $REXON_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"visibility": "public"}'

# Make a public file private and rename it
curl -X PATCH "https://cloud.rexonspace.in/api/v1/files/arch-v2" \
  -H "Authorization: Bearer $REXON_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"visibility": "private", "filename": "architecture-final.png"}'
```

---

## Delete a File (`DELETE /api/v1/files/:idOrSlug`)

Deletes the object from Cloudflare R2 storage and removes its link record from the database.

```bash
curl -X DELETE "https://cloud.rexonspace.in/api/v1/files/arch-v2" \
  -H "Authorization: Bearer $REXON_API_KEY"
```

**Response (`200 OK`):**

```json
{
  "ok": true,
  "id": "cm4x9abc0001...",
  "slug": "arch-v2"
}
```

---

## Direct File Access (`GET /:slug` & `HEAD /:slug`)

- **Public files (`isPublic: true`):**
  - Open `https://cloud.rexonspace.in/<slug>` directly in any browser, `<img>`, `<video>`, or `curl` without authentication.
  - Append `?download=1` (`https://cloud.rexonspace.in/<slug>?download=1`) to force `Content-Disposition: attachment` download instead of inline preview.
  - Supports HTTP `Range` requests (`206 Partial Content`) for media seeking and resumable downloads.
- **Private files (`isPublic: false`):**
  - Accessible in browsers when logged in as the file owner or an `ADMIN`.
  - Accessible programmatically via API key:

```bash
# Download a private file using your API key
curl -L -H "Authorization: Bearer $REXON_API_KEY" \
  "https://cloud.rexonspace.in/q4-report" -o secret.pdf
```

---

## Code Examples (JavaScript & Python)

### Node.js / TypeScript (`fetch`)

```ts
const BASE_URL = "https://cloud.rexonspace.in";
const API_KEY = process.env.REXON_API_KEY!;

// Upload a file (public or private)
async function uploadFile(filePath: string, visibility: "public" | "private") {
  const fs = await import("node:fs/promises");
  const path = await import("node:path");

  const buffer = await fs.readFile(filePath);
  const form = new FormData();
  form.append("file", new Blob([buffer]), path.basename(filePath));
  form.append("visibility", visibility);

  const res = await fetch(`${BASE_URL}/api/v1/upload`, {
    method: "POST",
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form,
  });

  if (!res.ok) throw new Error(await res.text());
  const { file } = await res.json();
  return file; // file.url is the direct link
}

// List public & private files
async function listFiles(visibility: "all" | "public" | "private" = "all") {
  const res = await fetch(`${BASE_URL}/api/v1/files?visibility=${visibility}`, {
    headers: { Authorization: `Bearer ${API_KEY}` },
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}
```

### Python (`requests`)

```python
import os
import requests

BASE_URL = "https://cloud.rexonspace.in"
API_KEY = os.environ["REXON_API_KEY"]
HEADERS = {"Authorization": f"Bearer {API_KEY}"}

# 1. Upload a file as public or private
with open("report.pdf", "rb") as f:
    resp = requests.post(
        f"{BASE_URL}/api/v1/upload",
        headers=HEADERS,
        files={"file": ("report.pdf", f, "application/pdf")},
        data={"visibility": "private", "slug": "monthly-report"},
    )
resp.raise_for_status()
uploaded = resp.json()["file"]
print("Direct URL:", uploaded["url"], "| Visibility:", uploaded["visibility"])

# 2. List all public and private files
files_resp = requests.get(f"{BASE_URL}/api/v1/files", headers=HEADERS)
files_resp.raise_for_status()
data = files_resp.json()
print("Summary:", data["summary"])
for item in data["files"]:
    print(f"[{item['visibility']}] {item['filename']} -> {item['url']}")

# 3. Toggle file visibility to public
patch_resp = requests.patch(
    f"{BASE_URL}/api/v1/files/{uploaded['slug']}",
    headers=HEADERS,
    json={"visibility": "public"},
)
patch_resp.raise_for_status()
```

---

## Error Responses

All API errors return JSON `{ "error": "<message>" }` with standard HTTP status codes:

| Status | Meaning |
| --- | --- |
| `400` | Bad request (missing file, invalid visibility flag, invalid slug format, etc.). |
| `401` | Missing, invalid, or expired API key (or disabled user account). |
| `403` | Authenticated user does not own the requested file (and is not an `ADMIN`). |
| `404` | File ID/slug not found. |
| `409` | Requested custom `slug` is already in use. |
| `413` | File exceeds 100 MB single-request limit on `/api/v1/upload` (use `/api/v1/upload/presign`). |
| `503` | Cloudflare R2 storage credentials are not configured on the server. |

