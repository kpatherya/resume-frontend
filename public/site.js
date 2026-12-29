const MANIFEST_URL = "/data/project-manifest.json";
// A card gets the yellow highlight when one of its links has this label.
const HIGHLIGHT_ACTION_LABEL = "arXiV";
const NEWS_INITIAL_SHOW = 3;
const NEWS_SHOW_MORE = 10;
const NEWS_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function createElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function createAction(action, projectTitle, className = "action-link") {
  const link = createElement("a", className, action.label);
  link.href = action.url;

  if (!action.url.startsWith("#") && !action.url.startsWith("mailto:")) {
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.setAttribute("aria-label", `${action.label} for ${projectTitle} (opens in a new tab)`);
  }

  return link;
}

function renderHero(site) {
  const bio = document.querySelector("#hero-heading");
  site.bio.forEach((paragraph) => {
    const body = createElement("p");
    paragraph.forEach((fragment) => {
      let content;
      if (fragment.url) {
        content = createAction({ label: fragment.text, url: fragment.url }, site.name, "profile-inline-link");
        content.setAttribute("aria-label", `${fragment.text} (opens in a new tab)`);
      } else {
        content = document.createTextNode(fragment.text);
      }
      if (fragment.strong) {
        const strong = createElement("strong");
        strong.append(content);
        content = strong;
      }
      body.append(content);
    });
    bio.append(body);
  });

  document.querySelector("#hero-actions").append(
    createAction(site.primaryAction, site.name, "profile-link"),
  );

  const heroActionUrls = new Set([site.primaryAction.url]);
  site.profileActions.forEach((action) => {
    if (!heroActionUrls.has(action.url)) {
      document.querySelector("#hero-actions").append(createAction(action, site.name, "profile-link"));
    }
  });
}

function renderThemes(themes) {
  const container = document.querySelector("#research-themes");
  themes.forEach((theme, index) => {
    const article = createElement("article", "theme-item");
    article.append(
      createElement("span", "theme-number", String(index + 1).padStart(2, "0")),
      createElement("h3", "", theme.title),
      createElement("p", "", theme.description),
    );
    container.append(article);
  });
}

function renderNews(news) {
  const container = document.querySelector("#news-content");
  const list = createElement("ol", "news-timeline");
  list.id = "news-timeline";
  const more = createElement("button", "news-more", "Read more news");
  const less = createElement("button", "news-more", "Read less news");
  more.type = "button";
  less.type = "button";
  more.setAttribute("aria-controls", list.id);
  less.setAttribute("aria-controls", list.id);
  let visibleCount = 0;

  function showNext(count, moveFocus = false) {
    const end = Math.min(visibleCount + count, news.length);
    let firstAdded;
    for (let i = visibleCount; i < end; i += 1) {
      const item = news[i];
      const [year, month] = item.date.split("-");
      const row = createElement("li", "news-row");
      const date = createElement("time", "news-date");
      date.dateTime = item.date;
      date.append(
        createElement("span", "news-year", year),
        document.createTextNode(" "),
        createElement("span", "news-month", NEWS_MONTHS[Number(month) - 1]),
      );
      const body = createElement("p", "news-body");
      item.content.forEach((fragment) => {
        let content = fragment.url
          ? createAction({ label: fragment.text, url: fragment.url }, "Latest News", "news-inline-link")
          : document.createTextNode(fragment.text);
        if (fragment.emphasis) {
          const emphasized = createElement("em");
          emphasized.append(content);
          content = emphasized;
        }
        body.append(content);
      });
      row.append(date, body);
      list.append(row);
      if (!firstAdded) firstAdded = row;
    }
    visibleCount = end;
    const hasMore = visibleCount < news.length;
    list.classList.toggle("has-more", hasMore);
    more.hidden = !hasMore;
    less.hidden = visibleCount <= NEWS_INITIAL_SHOW;
    if (moveFocus && firstAdded) {
      firstAdded.tabIndex = -1;
      firstAdded.focus();
    }
  }

  more.addEventListener("click", () => showNext(NEWS_SHOW_MORE, true));
  less.addEventListener("click", () => {
    list.replaceChildren();
    visibleCount = 0;
    showNext(NEWS_INITIAL_SHOW, true);
  });
  container.append(list, more, less);
  showNext(NEWS_INITIAL_SHOW);
}

function renderAuthors(authors) {
  const list = createElement("p", "project-authors");
  authors.forEach((author, index) => {
    if (index > 0) list.append(document.createTextNode(", "));
    if (author === "Kausar Patherya") {
      list.append(createElement("strong", "", author));
    } else {
      list.append(document.createTextNode(author));
    }
  });
  return list;
}

function hasHighlightActions(project) {
  return project.actions.some((action) => action.label === HIGHLIGHT_ACTION_LABEL);
}

function renderProjectCard(project) {
  const highlightedClass = hasHighlightActions(project) ? " project-card-highlighted" : "";
  const article = createElement("article", `project-card project-card-${project.tier}${highlightedClass}`);
  // pageUrl, when set, sends the image, title and "project page" links to an external page.
  const projectUrl = project.pageUrl || `/projects/${project.slug}/index.html`;
  const mediaLink = createElement("a", "project-media");
  mediaLink.href = projectUrl;
  mediaLink.target = "_blank";
  mediaLink.rel = "noopener noreferrer";
  mediaLink.setAttribute("aria-label", `View ${project.title} project details (opens in a new tab)`);

  const image = createElement("img");
  image.src = project.image.src;
  image.alt = project.image.alt;
  image.loading = "lazy";
  mediaLink.append(image);

  const body = createElement("div", "project-card-body");
  const meta = createElement("div", "project-meta");
  meta.append(
    createElement("span", "project-eyebrow", project.eyebrow),
    createElement("span", "status-tag", project.status),
  );

  const heading = createElement("h3");
  const titleLink = createElement("a", "project-title-link", project.title);
  titleLink.href = projectUrl;
  titleLink.target = "_blank";
  titleLink.rel = "noopener noreferrer";
  heading.append(titleLink);
  if (project.isNew) heading.append(createElement("span", "new-tag", "New"));

  body.append(
    meta,
    heading,
  );
  if (project.authors?.length) body.append(renderAuthors(project.authors));
  body.append(
    createElement("p", "project-headline", project.headline),
    createElement("p", "project-summary", project.summary),
  );

  const actions = createElement("div", "project-actions");
  actions.append(createAction({ label: "project page", url: projectUrl }, project.title, "action-link action-link-primary"));
  project.actions.forEach((action) => actions.append(createAction(action, project.title)));
  body.append(actions);
  article.append(mediaLink, body);
  return article;
}

function renderProjects(projects) {
  const destinations = {
    publication: document.querySelector("#publication-projects"),
    featured: document.querySelector("#featured-projects"),
    supporting: document.querySelector("#supporting-projects"),
  };

  projects.forEach((project) => {
    const destination = destinations[project.tier] ?? destinations.supporting;
    destination.append(renderProjectCard(project));
  });
}

// The manifest's lastUpdated comes from the latest commit (tools/build_manifest.py),
// so the footer moves on by itself whenever main is pushed.
function renderLastUpdated(lastUpdated, slot) {
  if (!slot || !lastUpdated?.label) return;
  const time = createElement("time", "", lastUpdated.label);
  if (lastUpdated.date) time.dateTime = lastUpdated.date;
  slot.replaceChildren("Last updated ", time);
  slot.hidden = false;
}

function renderLoadError() {
  document.querySelector("#hero-heading").replaceChildren(
    createElement("p", "load-error", "The profile could not be loaded. Please refresh the page."),
  );
  const message = createElement("p", "load-error", "The project catalog could not be loaded. Please refresh the page.");
  document.querySelector("#publication-projects").replaceChildren(message);
  document.querySelector("#news-content").replaceChildren(
    createElement("p", "load-error", "The latest news could not be loaded. Please refresh the page."),
  );
}

async function initializePortfolio() {
  try {
    const response = await fetch(MANIFEST_URL);
    if (!response.ok) throw new Error(`Manifest request failed: ${response.status}`);
    const manifest = await response.json();
    renderHero(manifest.site);
    renderThemes(manifest.researchThemes);
    renderNews(manifest.news);
    renderProjects(manifest.projects);
    renderLastUpdated(manifest.lastUpdated, document.querySelector("#last-updated"));
  } catch (error) {
    console.error(error);
    renderLoadError();
  }
}

initializePortfolio();