# Frontend Infrastructure of my AWS Resume
## Project introduction

The [AWS Resume Challenge](https://cloudresumechallenge.dev/docs/the-challenge/aws/), created by [Forrest Brazeal](https://www.linkedin.com/in/forrestbrazeal), gave me a hands-on opportunity to build a full-stack web application on AWS. The ask was deceptively simple: build a personal website that would keep a count of the number of times it’s visited. That was until I went over the steps I would have to take to create the website. I created a dedicated frontend and backend, integrated the two, and automated the entire development process using IaC and CI/CD best practices.

![Complete architecture diagram](full-architecture.png)

## Repository layout

- `public/` — everything served on the live site. The `Upload Website` action syncs this directory (and only this directory) to S3 on every push to `main`. CloudFront invalidation is **not** automated; see `.github/workflows/main.yml`.
- `blog/` — Jekyll blog source, imported from `kausar-blog-jekyll` with `git subtree` so it is versioned here rather than in a separate clone. See [blog/README.md](blog/README.md) for the post-publishing workflow. Nothing in `blog/` is deployed directly; posts are rendered into `public/`.
- `content/` — source of truth for the site copy. `content/site.json` holds the site chrome, research themes, news, and project display order; `content/projects/<slug>.json` holds one project write-up each. `content/project_manifest_draft.yml` remains a working audit document.
- `tools/build_manifest.py` — assembles those sources into `public/data/project-manifest.json`. That file is **generated, not committed** (it is gitignored) and is rebuilt by CI before every deploy.

## Revising a project write-up

Each project lives in its own file, so the seven write-ups can be revised on
independent branches and merged into `main` in any order without conflicts.

```bash
./tools/revise.sh list             # every project and whether a branch exists
./tools/revise.sh start polaris    # creates/switches to kausar/polaris off origin/main
# ...rewrite content/projects/polaris.json...
./tools/revise.sh preview          # builds the manifest, serves http://localhost:8000
./tools/revise.sh ship polaris     # validates, pushes, opens a PR into main
./tools/revise.sh sync             # rebase onto the latest main if it has moved
```

If you serve `public/` yourself instead of using `preview`, rebuild the manifest
after every edit to `content/`, or your changes won't show up:

```bash
python3 tools/build_manifest.py    # add --check to validate without writing
cd public && python3 -m http.server 8765
```

For emphasis on a project detail page, wrap text in `**` in the `problem`,
`contribution`, `pipeline`, `evidence`, or `limitations` fields. The summary
is plain text because it also appears on the homepage and in page metadata.

`.github/workflows/validate.yml` runs on every `kausar/**` push and every PR into
`main`. It validates the manifest sources and fails a revision branch that edits
another project's file. Merging the PR triggers `Upload Website`, which rebuilds
the manifest and syncs `public/` to S3.

## Updating the introduction

Edit `site.bio` in `content/site.json`. Each array is a paragraph of text
fragments; use `{"text": "..."}` for plain text, add a `url` for an inline
HTTP(S) link, or `"strong": true` for bold text. Include spaces and punctuation
in the fragments where needed. Rebuild the manifest to preview the changes.

## Updating Latest News

Add entries to the `news` array in `content/site.json`, newest first. Each
entry has a `date` in `YYYY-MM` format and a `content` array of text fragments.
Use `{"text": "..."}` for plain text and
`{"text": "link label", "url": "https://example.com"}` for an inline link;
add `"emphasis": true` to italicize a fragment. Include spaces and punctuation
in the fragments where needed. Links must use absolute HTTP(S) URLs. The first
three entries appear initially; readers can reveal older entries in batches of
ten and use “Read less news” to return to the concise view. Run
`python3 tools/build_manifest.py` to validate and rebuild the manifest to
preview changes.

To pull later blog changes from the standalone repo, or push changes back to it:

```bash
git subtree pull --prefix=blog <blog-repo-url> <branch>
git subtree push --prefix=blog <blog-repo-url> <branch>
```

## Building the frontend infrastructure

In this README, I will go over how I created the frontend for the AWS Resume Challenge.

![Frontend infrastructure](frontend-architecture.png)

The build process consisted of 3 stages:

* Writing HTML, JavaScript, and CSS code to design the frontend. I did the bare minimum here since the focus of this project was not web development.
* Creating a domain name and linking the S3 bucket to it using CloudFront.
* Building a CI/CD pipeline using GitHub actions (.github/workflows). Any change I push to this frontend repository is reflected in near real-time on the live website.


The learning curve here was primarily concentrated within the DNS configuration of the website. After buying the domain name, validating it through the Certificate Manager, and then creating the CloudFront distribution was a lengthy process. In the process, though, I was able to gain a firm understanding of the networking piece of this project.


And [here’s the frontend](https://kausarpatherya.com)!

The primary job of the AWS frontend architecture is to display the visit count. The count data is received from the underlying database. I also used this opportunity to host my own blog using Jekyll, a static site generator. More details have been included in [this](https://github.com/kpatherya/kausar-blog-jekyll) repository.

## Summary


Despite the occasional struggles, I thoroughly enjoyed the entire learning process. I now have a solid foundational understanding of AWS that wouldn’t have been possible to acquire by just passing certifications. I look forward to working on more projects and deepening my understanding.


Thanks for reading! Please find my backend repository linked [here](https://github.com/kpatherya/resume-backend).
