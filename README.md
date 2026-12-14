# Job search dashboard

Static dashboard of submitted job applications.

**Live site:** https://yashaswini8129-hash.github.io/job-search-dashboard/

## Update the data

Replace `data/applications.json` and push to `main`. The page loads that file when it opens. No build step.

Keep this shape (`updated` plus an `applications` list). Missing fields are fine, and new status values show up as-is.

```json
{
  "updated": "2026-12-14",
  "applications": [
    {
      "company": "Example",
      "role": "Software Engineer",
      "job_id": "123",
      "url": "https://example.com/jobs/123",
      "site": "Greenhouse",
      "status": "Submitted",
      "submitted_at": "2026-12-14 16:45 ET",
      "applied_by": "",
      "reply_status": "",
      "date": "2026-12-14"
    }
  ]
}
```

This repository is public. Do not put phone numbers, email addresses, physical addresses, salary, or visa details in the file.

## GitHub Pages

Deploys on every push to `main` via GitHub Actions.

In the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
