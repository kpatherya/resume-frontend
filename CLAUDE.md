# kausarpatherya.com

Static site: plain HTML, CSS and JavaScript, no framework or bundler. This repository is public.

## Commands

- Validate content: `python3 tools/build_manifest.py --check`
- Run tests: `python3 -m unittest discover -s tools -p 'test_*.py'`
- Preview: `./tools/revise.sh preview`, then open http://localhost:8000. It rebuilds the manifest once at startup, so after a later edit to `content/`, run `python3 tools/build_manifest.py` and refresh.

A change is done when validation and tests pass and you have looked at every affected page in the preview, at desktop and phone width.

## Where content lives

- Edit project copy in `content/projects/<slug>.json`, and the bio, news and project order in `content/site.json`.
- Never edit `public/data/project-manifest.json`. It is generated and gitignored.
- `status` is the small italic label on a project card and page. `tier` picks the homepage section.
- Each `public/projects/<slug>/index.html` is an empty shell filled in by `public/project.js`. The validator requires that file for every project, so don't delete one. `public/projects/flash-fusion/index.html` is the exception: it redirects to https://flash-fusion.github.io/.
- `site.js` gives a card the yellow highlight when one of its links is labelled `arXiV` (`HIGHLIGHT_ACTION_LABEL`). Renaming or removing that link drops the highlight.
- An optional `pageUrl` in a project's JSON sends its image, title and "project page" links to an external page instead of `/projects/<slug>/index.html`. Flash-Fusion uses it for https://flash-fusion.github.io/.
- Blog posts under `public/YYYY/` are pre-rendered HTML with sources in `blog/_posts/`. Keep published URLs working.

## Branches and deploying

- Merging or pushing to `main` publishes to the live site right away, including the CloudFront refresh. (The READMEs say the refresh is manual; they are out of date.) Never push to or merge into `main` without my explicit go-ahead.
- Work on a branch and open a pull request.
- Branches named `kausar/<slug>` may change only that one project's JSON, and CI fails otherwise. For work across projects, use another name, such as `site/<topic>`.

## Content rules

- `docs/` is gitignored because it holds private drafts. Never commit, copy or upload anything from it. Facts may go on the site only when I ask for them.
- Every number and claim needs a source: a paper, a repository or something I told you. If you can't find one, leave it out and tell me.
- Flash-Fusion and Sting-Sense are separate projects, and their descriptions and results must not mix:
  - Sting-Sense is the campus bus sensing work. arXiv 2511.11885 **v1** describes it, although v1 is titled "Flash-Fusion".
  - Flash-Fusion is the typed query-plan framework. arXiv 2511.11885 **v2** describes it.
- Write in first person where the site already does, in plain sentences without hype.

## Working with me

I prefer the chat to the terminal. Run commands yourself, and when I have to do something, give me the clicks.
