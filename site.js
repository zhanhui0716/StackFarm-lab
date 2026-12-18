const initialContent = window.labContent;
const lab = initialContent || { name: document.title, news: [], projects: [], people: [], publications: [] };
let homeNews = lab.news;
const scripts = new Map();
function loadScript(url) {
  if (!scripts.has(url)) {
    scripts.set(url, new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = url;
      script.onload = resolve;
      script.onerror = () => {
        scripts.delete(url);
        script.remove();
        reject(new Error("加载失败：" + url));
      };
      document.head.append(script);
    }));
  }
  return scripts.get(url);
}
let fullContentReady = false;
let sectionContentReady = false;
async function loadFullContent() {
  if (fullContentReady) return;
  await loadScript("content.js?v=20261213");
  const content = window.labContent;
  if (!Array.isArray(content?.news) || !Array.isArray(content?.projects) || !content.projects.length) {
    throw new Error("网站完整内容不可用");
  }
  Object.assign(lab, content);
  if (!initialContent) homeNews = content.news;
  fullContentReady = sectionContentReady = true;
}
async function prepareRoute(route) {
  if (!initialContent) return loadFullContent();
  if (route === "home") return;
  if (route.startsWith("news/")) {
    await loadFullContent();
  } else if (!sectionContentReady) {
    try {
      await loadScript("section-content.js?v=20261213");
      if (!Array.isArray(window.labSectionContent?.projects)) throw new Error("栏目内容不可用");
      if (!fullContentReady) Object.assign(lab, window.labSectionContent);
      sectionContentReady = true;
    } catch {
      await loadFullContent();
    }
  }
}
const main = document.querySelector("main");
const navLinks = [...document.querySelectorAll("nav a")];
const compactEffects = matchMedia("(max-width: 680px), (pointer: coarse)");
const collections = {
  get people() { return ["团队", lab.people]; },
  get publications() { return ["成果", lab.publications]; },
  get news() { return ["动态", lab.news]; }
};

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function link(text, href, className) {
  const node = element("a", text, className);
  node.href = href;
  return node;
}

function heading(title, description) {
  const header = element("header", "", "page-heading");
  header.append(element("h1", title));
  if (description) header.append(element("p", description));
  main.append(header);
  return header;
}

function projectGrid(projects = lab.projects) {
  const grid = element("div", "", "project-grid");
  for (const project of projects) {
    const card = link("", "#project/" + encodeURIComponent(project.id), "project");
    const cover = element("div", "", "cover");
    if (project.image) {
      // The card title already names the project, so the photo stays decorative.
      const image = element("img");
      image.alt = "";
      image.loading = "lazy";
      image.decoding = "async";
      image.referrerPolicy = "no-referrer";
      image.addEventListener("error", () => {
        image.remove();
        cover.setAttribute("aria-hidden", "true");
      }, { once: true });
      image.src = project.image;
      cover.append(image);
    } else {
      cover.setAttribute("aria-hidden", "true");
    }
    const details = element("div", "", "project-details");
    const arrow = element("span", "↗", "project-arrow");
    arrow.setAttribute("aria-hidden", "true");
    details.append(element("h3", project.title), arrow, element("p", project.description));
    card.append(cover, details);
    grid.append(card);
  }
  return grid;
}

function newsDate(entry) {
  if (entry.meta) return "发布日期 · " + entry.meta;
  if (entry.eventDate) return "活动日期 · " + entry.eventDate;
  return "发布日期未收录";
}

function list(entries, emptyMessage, newsLinks = false) {
  const container = element("div", "", "entries");
  if (!entries.length) container.append(element("p", emptyMessage, "empty"));
  for (const entry of entries) {
    const row = element("article", "", "entry");
    const title = element("h3");
    const href = newsLinks ? "#news/" + encodeURIComponent(entry.id) : entry.url;
    title.append(href ? link(entry.title, href) : document.createTextNode(entry.title));
    row.append(title);
    if (entry.meta && !newsLinks) row.append(element("p", entry.meta, "entry-meta"));
    if (entry.description) row.append(element("p", entry.description, newsLinks ? "entry-summary" : ""));
    if (!newsLinks && entry.sourceUrl) row.append(link(entry.sourceLabel, entry.sourceUrl, "entry-source"));
    if (newsLinks) row.append(element("p", newsDate(entry), "entry-meta news-date"));
    container.append(row);
  }
  return container;
}

function achievements(previewLimit) {
  const categories = [["all", "全部"], ["copyright", "软著"], ["project", "项目"], ["competition", "竞赛"]];
  const projectEntries = lab.projects.map(project => ({
    ...project,
    category: "project",
    url: "#project/" + encodeURIComponent(project.id)
  }));
  const entries = [...lab.publications, ...projectEntries];
  const controls = element("div", "", "achievement-filters");
  controls.setAttribute("role", "group");
  controls.setAttribute("aria-label", "成果分类");
  const results = element("div");
  const buttons = new Map();

  function select(category) {
    for (const [key, button] of buttons) {
      button.setAttribute("aria-pressed", String(key === category));
    }
    const matching = category === "all" ? entries : entries.filter(entry => entry.category === category);
    const visible = previewLimit ? matching.slice(0, previewLimit) : matching;
    results.replaceChildren(list(visible, category === "copyright" ? "暂无已收录的软著。" : "暂无相关成果。"));
  }

  for (const [key, label] of categories) {
    const button = element("button", label);
    button.type = "button";
    button.addEventListener("click", () => select(key));
    buttons.set(key, button);
    controls.append(button);
  }
  main.append(controls, results);
  select("all");
}

let newsSearchIndex;
let newsArchiveObserver;
function scrollAheadMargin() {
  return Math.max(640, window.innerHeight) + "px 0px";
}
let archivePosition;
function rememberArchive() {
  return {
    query: main.querySelector('input[type=search]')?.value || '',
    count: main.querySelectorAll('.entry').length,
    y: window.scrollY
  };
}

function newsArchive(previewLimit, position) {
  const toolbar = element("div", "", "archive-toolbar");
  const label = element("label", "搜索动态");
  const input = element("input");
  input.type = "search";
  input.placeholder = "输入标题、年份或关键词";
  label.append(input);
  const count = element("p", "", "archive-count");
  count.setAttribute("role", "status");
  const results = element("div");
  toolbar.append(label, count);
  main.append(toolbar, results);

  if (previewLimit) {
    count.textContent = (lab.newsTotal ?? lab.news.length) + " 条动态";
    results.append(list(lab.news.slice(0, previewLimit), "", true));
    return;
  }

  input.value = position?.query || "";
  let previousQuery;
  let pendingFilter;
  function filter() {
    const query = input.value.trim().toLocaleLowerCase();
    if (!fullContentReady) {
      results.hidden = Boolean(query);
      return;
    }
    results.hidden = false;
    if (query === previousQuery) return;
    previousQuery = query;
    let entries = lab.news;
    if (query) {
      newsSearchIndex ??= lab.news.map(entry => ({
        entry,
        text: [entry.title, entry.meta, entry.eventDate, entry.description, ...(entry.body || [])].join(" ").toLocaleLowerCase()
      }));
      entries = newsSearchIndex.filter(item => item.text.includes(query)).map(item => item.entry);
    }
    count.textContent = entries.length + " 条动态";
    newsArchiveObserver?.disconnect();
    newsArchiveObserver = undefined;
    if (!entries.length) {
      results.replaceChildren(list([], "没有找到匹配的动态。", true));
      return;
    }
    const pageSize = 16;
    const initialSize = Math.max(pageSize, position?.count || 0);
    position = undefined;
    const visible = list(entries.slice(0, initialSize), "", true);
    results.replaceChildren(visible);
    if (entries.length <= initialSize) return;
    let next = initialSize;
    const more = element("button", "加载更多动态", "archive-more");
    more.type = "button";
    results.append(more);
    function appendPage() {
      if (!main.contains(more)) return;
      const page = list(entries.slice(next, next + pageSize), "", true);
      visible.append(...page.children);
      next += pageSize;
      if (next >= entries.length) {
        newsArchiveObserver?.disconnect();
        newsArchiveObserver = undefined;
        more.remove();
      }
    }
    more.addEventListener("click", appendPage);
    if (typeof IntersectionObserver === "function") {
      newsArchiveObserver = new IntersectionObserver(records => {
        if (records.some(record => record.isIntersecting)) appendPage();
      }, { rootMargin: scrollAheadMargin() });
      newsArchiveObserver.observe(more);
    }
  }
  function scheduleFilter() {
    cancelAnimationFrame(pendingFilter);
    pendingFilter = requestAnimationFrame(() => {
      if (main.contains(input)) filter();
    });
  }
  input.addEventListener("input", event => {
    if (!event.isComposing) scheduleFilter();
  });
  input.addEventListener("compositionend", scheduleFilter);
  if (fullContentReady) {
    filter();
  } else {
    count.textContent = lab.newsTotal + " 条动态";
    results.append(list(lab.news.slice(0, 8), "", true));
    const retry = element("button", "重新加载完整动态", "archive-more");
    retry.type = "button";
    async function completeArchive() {
      retry.remove();
      count.textContent = "共 " + lab.newsTotal + " 条动态，正在加载完整列表…";
      results.setAttribute("aria-busy", "true");
      try {
        await loadFullContent();
        if (main.contains(input)) filter();
      } catch {
        if (!main.contains(input)) return;
        count.textContent = "完整动态暂无法加载";
        toolbar.after(retry);
      } finally {
        results.removeAttribute("aria-busy");
      }
    }
    retry.addEventListener("click", completeArchive);
    completeArchive();
  }
}

function indexSection(title, content, href) {
  const section = element("section", "", "index-section");
  const header = element("header", "", "section-heading");
  header.append(element("h2", title));
  if (href) header.append(link("查看全部 ↗", href));
  section.append(header, content);
  main.append(section);
}

function emailLink(address) {
  const node = link("", "mailto:" + address, "member-email");
  const at = address.indexOf("@");
  // Break long addresses before the domain instead of mid-word.
  if (at > 0) node.append(address.slice(0, at), element("wbr"), address.slice(at));
  else node.textContent = address;
  return node;
}

function memberCard(memberName, member) {
  const card = element("li", "", "member-card");
  const photo = element("div", "", "member-photo");
  if (member?.photo) {
    const image = element("img");
    image.alt = "";
    image.loading = "eager";
    image.decoding = "async";
    image.addEventListener("error", () => {
      image.remove();
      photo.classList.add("is-empty");
      photo.dataset.initial = memberName.slice(0, 1);
    }, { once: true });
    image.src = member.photo;
    photo.append(image);
  } else {
    photo.classList.add("is-empty");
    photo.dataset.initial = memberName.slice(0, 1);
  }
  photo.setAttribute("aria-hidden", "true");
  const name = element("p", "", "member-name");
  name.append(element("strong", memberName));
  if (member?.year) name.append(element("span", member.year));
  card.append(photo, name);
  if (member?.email) card.append(emailLink(member.email));
  return card;
}

function memberGrid(project) {
  const members = lab.memberProfiles?.[project.id] || [];
  const grid = element("ul", "", "member-grid");
  for (const memberName of project.members || []) {
    grid.append(memberCard(memberName, members.find(profile => profile.name === memberName)));
  }
  return grid;
}

let memberDirectoryObserver;
function memberDirectory() {
  const directory = element("div", "", "member-directory");
  const groups = Object.entries(lab.memberProfiles || {});
  let nextGroup = 0;

  function appendGroup([projectId, members]) {
    const project = lab.projects.find(entry => entry.id === projectId);
    if (!project) return;
    const group = element("section", "", "member-group");
    const title = element("h3");
    title.append(link(project.title, "#project/" + encodeURIComponent(project.id)));
    const count = element("span", (project.members || members).length + " 人", "member-count");
    title.append(count);
    group.append(title, memberGrid(project));
    directory.insertBefore(group, sentinel);
  }

  const sentinel = element("div", "", "member-load-sentinel");
  sentinel.setAttribute("aria-hidden", "true");
  directory.append(sentinel);
  const initialCount = typeof IntersectionObserver === "function" ? Math.min(2, groups.length) : groups.length;
  while (nextGroup < initialCount) appendGroup(groups[nextGroup++]);
  if (nextGroup < groups.length) {
    const observer = new IntersectionObserver(entries => {
      if (!main.contains(sentinel) || !entries.some(entry => entry.isIntersecting)) return;
      observer.unobserve(sentinel);
      appendGroup(groups[nextGroup++]);
      if (nextGroup < groups.length) observer.observe(sentinel);
      else {
        observer.disconnect();
        sentinel.remove();
      }
    }, { rootMargin: scrollAheadMargin() });
    memberDirectoryObserver = observer;
    observer.observe(sentinel);
  } else {
    sentinel.remove();
  }
  return directory;
}

const carouselCleanups = [];
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const carouselPosts = {
  awards: [["qzone-40", "中国软件杯全国总决赛"], ["qzone-45", "服务外包创新创业大赛"], ["qzone-7", "江苏省大学生计算机设计大赛"]],
  software: [["project-meeting-2026-12-09", "项目进展与参赛准备组会"], ["qzone-10", "多项目研发研讨会"], ["qzone-11", "智能科技项目研讨"], ["qzone-12", "学生团队汇报项目进展"]],
  team: [["open-source-summer-2026-12-04", "开源之夏校园行"], ["qzone-2", "新学期第一次组会"], ["qzone-33", "科技社与开放原子开源社团建"], ["qzone-41", "实验室年度总结表彰大会"]]
};

function featureCarousel(title, category) {
  const carousel = element("figure", "", "feature-art carousel");
  carousel.setAttribute("aria-label", title + "图片轮播");
  const slide = link("", "#news", "carousel-slide");
  const caption = element("span", "", "carousel-caption");
  const controls = element("div", "", "carousel-controls");
  const previous = element("button", "‹");
  const next = element("button", "›");
  const playback = element("button");
  previous.setAttribute("aria-label", "上一张");
  next.setAttribute("aria-label", "下一张");
  for (const button of [previous, playback, next]) button.type = "button";
  controls.append(previous, playback, next);
  carousel.append(slide, controls);

  const slides = carouselPosts[category].map(([id, caption]) => {
    const post = homeNews.find(item => item.id === id);
    const urls = (post?.images || []).slice(0, 3);
    return {id, caption, urls};
  });
  let current = 0;
  let pendingImage;
  let playing = !reducedMotion.matches;
  let hovering = false;
  function show(index) {
    current = (index + slides.length) % slides.length;
    const item = slides[current];
    const image = element("img");
    pendingImage = image;
    image.alt = "";
    image.decoding = "async";
    image.referrerPolicy = "no-referrer";
    function present() {
      if (pendingImage !== image) return;
      slide.href = "#news/" + item.id;
      caption.textContent = item.caption;
      slide.replaceChildren(image, caption);
    }
    let photo = 0;
    function tryPhoto() {
      if (pendingImage !== image) return;
      if (photo < item.urls.length) image.src = item.urls[photo++];
      else if (!slide.firstChild) {
        image.hidden = true;
        present();
      }
    }
    image.addEventListener("error", tryPhoto);
    image.addEventListener("load", present, { once: true });
    tryPhoto();
  }
  function setPlayback(value) {
    playing = value;
    playback.textContent = value ? "Ⅱ" : "▷";
    playback.setAttribute("aria-label", value ? "暂停轮播" : "播放轮播");
  }
  previous.addEventListener("click", () => { setPlayback(false); show(current - 1); });
  next.addEventListener("click", () => { setPlayback(false); show(current + 1); });
  playback.addEventListener("click", () => setPlayback(!playing));
  carousel.addEventListener("pointerenter", () => { hovering = true; });
  carousel.addEventListener("pointerleave", () => { hovering = false; });
  let nearby = false;
  const observer = typeof IntersectionObserver === "function" && new IntersectionObserver(([entry]) => {
    nearby = entry.isIntersecting;
    if (nearby && !slide.firstChild) show(current);
  }, { rootMargin: scrollAheadMargin() });
  function startCarousel() {
    if (observer) observer.observe(carousel);
    else { nearby = true; show(current); }
  }
  startCarousel();
  const timer = setInterval(() => {
    if (nearby && playing && !hovering && !carousel.contains(document.activeElement) && !document.hidden) show(current + 1);
  }, 6000);
  carouselCleanups.push(() => {
    pendingImage = undefined;
    clearInterval(timer);
    if (observer) observer.disconnect();
  });
  setPlayback(playing);
  return carousel;
}

function createNewsViewer(images) {
  const dialog = element("dialog", "", "news-viewer");
  dialog.setAttribute("aria-label", "动态图片查看器");
  const stage = element("div", "", "news-viewer-stage");
  const feedback = element("p", "", "news-viewer-feedback");
  feedback.setAttribute("role", "status");
  const preloaded = new Map();
  const status = element("p");
  status.setAttribute("aria-live", "polite");
  let index = 0;
  function show(nextIndex) {
    index = (nextIndex + images.length) % images.length;
    const photo = element("img");
    photo.referrerPolicy = "no-referrer";
    photo.alt = "动态配图 " + (index + 1);
    feedback.textContent = "正在加载图片…";
    stage.replaceChildren(photo, feedback);
    photo.addEventListener("load", () => {
      if (photo.parentNode !== stage || !dialog.open) return;
      feedback.textContent = "";
      const neighbors = new Set([(index + 1) % images.length, (index + images.length - 1) % images.length]);
      neighbors.delete(index);
      for (const key of preloaded.keys()) if (!neighbors.has(key)) preloaded.delete(key);
      for (const key of neighbors) {
        if (preloaded.has(key)) continue;
        const preview = new Image();
        preview.referrerPolicy = "no-referrer";
        preview.fetchPriority = "low";
        preview.src = images[key];
        preloaded.set(key, preview);
      }
    });
    photo.addEventListener("error", () => {
      if (photo.parentNode !== stage) return;
      photo.hidden = true;
      feedback.textContent = "图片暂无法加载";
    });
    photo.src = images[index];
    status.textContent = (index + 1) + " / " + images.length;
  }
  function control(text, label, action) {
    const button = element("button", text);
    button.type = "button";
    button.setAttribute("aria-label", label);
    button.addEventListener("click", action);
    return button;
  }
  const controls = element("div", "", "news-viewer-controls");
  if (images.length > 1) controls.append(control("‹", "上一张", () => show(index - 1)));
  controls.append(status);
  if (images.length > 1) controls.append(control("›", "下一张", () => show(index + 1)));
  controls.append(control("×", "关闭图片", () => dialog.close()));
  dialog.append(stage, controls);
  let swipe;
  stage.addEventListener("pointerdown", event => {
    if (event.pointerType !== "touch" || !event.isPrimary || images.length < 2) return;
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener("pointercancel", () => { swipe = undefined; });
  stage.addEventListener("pointerup", event => {
    if (swipe?.id !== event.pointerId) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    swipe = undefined;
    if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.4) show(index + (dx < 0 ? 1 : -1));
  });
  dialog.addEventListener("keydown", event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    show(index + (event.key === "ArrowLeft" ? -1 : 1));
  });
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    preloaded.clear();
    swipe = undefined;
    stage.replaceChildren();
    dialog.remove();
  });
  return nextIndex => {
    document.body.append(dialog);
    dialog.showModal();
    show(nextIndex);
  };
}

function render(route = location.hash.slice(1) || "home", previewLimit) {
  const refresh = route === "news" && main.dataset.page === "news" && !previewLimit
    ? rememberArchive() : null;
  window.applyLabUpdates?.();
  newsArchiveObserver?.disconnect();
  newsArchiveObserver = undefined;
  memberDirectoryObserver?.disconnect();
  memberDirectoryObserver = undefined;
  for (const cleanup of carouselCleanups.splice(0)) cleanup();
  const project = lab.projects.find(item => route === "project/" + encodeURIComponent(item.id));
  const newsDetail = route.startsWith("news/");
  const post = newsDetail && lab.news.find(entry => route === "news/" + encodeURIComponent(entry.id));
  main.replaceChildren();
  document.title = lab.name;
  main.dataset.page = project ? "project" : route;
  for (const item of navLinks) {
    if (item.hash === "#" + route || (project && item.hash === "#research") || (newsDetail && item.hash === "#news")) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  }

  if (newsDetail) {
    main.append(link("← 返回动态列表", "#news", "back"));
    if (post) {
      heading(post.title, newsDate(post));
      document.title = post.title + " · " + lab.name;
      const article = element("article", "", "news-body");
      const paragraphs = post.body || (post.description ? post.description.split("\n") : []);
      for (const paragraph of paragraphs) article.append(element("p", paragraph));
      if (post.excerptOnly && (!post.body || !post.sourceUrl)) {
        article.append(element("p", "仅收录 QQ 空间备份中的原帖摘要。", "entry-meta"));
      }
      if (post.sourceUrl) {
        const source = link("查看学校官网报道与原文 →", post.sourceUrl);
        article.append(source);
      }
      if (post.images?.length) {
        const gallery = element("div", "", "news-gallery");
        const openViewer = createNewsViewer(post.images);
        for (const [index, url] of post.images.entries()) {
          const figure = element("figure");
          const image = element("img");
          image.alt = "动态原帖配图 " + (index + 1);
          image.loading = "lazy";
          image.decoding = "async";
          image.referrerPolicy = "no-referrer";
          const thumbnail = element("button", "", "news-thumbnail");
          thumbnail.type = "button";
          thumbnail.setAttribute("aria-label", "放大查看配图 " + (index + 1));
          thumbnail.addEventListener("click", () => openViewer(index));
          thumbnail.append(image);
          const unavailable = element("figcaption", "原帖配图 " + (index + 1) + " 暂无法加载");
          unavailable.hidden = true;
          image.addEventListener("error", () => {
            thumbnail.hidden = true;
            unavailable.hidden = false;
          });
          figure.append(thumbnail, unavailable);
          gallery.append(figure);
          image.src = url;
        }
        article.append(gallery);
      }
      main.append(article);
    } else {
      heading("未找到这条动态");
    }
  } else if (project) {
    main.append(link("← 所有研发项目", "#research", "back"));
    heading(project.title, project.description);
    document.title = project.title + " · " + lab.name;
    if (project.image) {
      const image = element("img", "", "project-image");
      image.alt = "";
      image.decoding = "async";
      image.referrerPolicy = "no-referrer";
      image.addEventListener("error", () => image.remove(), { once: true });
      image.src = project.image;
      main.append(image);
    }
    if (project.body) main.append(element("p", project.body, "project-body"));
    if (project.images?.length > 1) {
      const gallery = element("div", "", "news-gallery");
      const openViewer = createNewsViewer(project.images);
      project.images.slice(1).forEach((src, index) => {
        const button = element("button", "", "news-thumbnail");
        button.type = "button";
        const image = element("img");
        image.alt = project.title + " 配图 " + (index + 1);
        image.loading = "lazy";
        image.decoding = "async";
        image.src = src;
        button.append(image);
        button.onclick = () => openViewer(index + 1);
        const frame = element("figure");
        frame.append(button);
        gallery.append(frame);
      });
      main.append(gallery);
    }
    if (project.members?.length) {
      indexSection("项目成员", element("p", project.members.join("、")));
    }
    for (const [title, entries] of Object.values(collections)) {
      if (entries === lab.people) continue;
      const related = entries.filter(entry => entry.projects?.includes(project.id));
      if (related.length) indexSection(title, list(related, "", entries === lab.news));
    }
  } else if (route === "research") {
    heading("研发项目", "浏览实验室的项目方向、研发计划与相关组会。");
    const projects = previewLimit ? lab.projects.slice(0, previewLimit) : lab.projects;
    const featured = projects.filter(project => project.featured);
    if (featured.length) {
      indexSection("核心研发项目", projectGrid(featured));
      const otherProjects = projects.filter(project => !project.featured);
      if (otherProjects.length) indexSection("其他研发与历史项目", projectGrid(otherProjects));
    } else {
      main.append(projectGrid(projects));
    }
  } else if (route === "people") {
    heading("团队");
    document.title = "团队 · " + lab.name;
    const teachers = lab.people.filter(person => person.meta?.includes("指导教师"));
    const activities = lab.people.filter(person => person.url?.startsWith("#news/"));
    if (teachers.length) indexSection("指导教师", list(teachers));
    if (!previewLimit) {
      indexSection("项目组成员", memberDirectory());
      if (activities.length) indexSection("团队活动", list(activities));
    }
  } else if (Object.hasOwn(collections, route)) {
    const [title, entries] = collections[route];
    heading(title, route === "news" ? "整理自实验室官方 QQ 空间及金陵科技学院官网。部分动态为原帖摘要。" : undefined);
    document.title = title + " · " + lab.name;
    if (route === "news") {
      newsArchive(previewLimit, refresh || archivePosition);
      if (refresh) window.scrollTo(0, refresh.y);
    } else if (route === "publications") achievements(previewLimit);
    else main.append(list(previewLimit ? entries.slice(0, previewLimit) : entries, "暂无条目。"));
  } else if (route === "about") {
    heading("关于实验室", lab.intro);
    indexSection("发展与实践", list(lab.about));
    if (lab.contact) indexSection("联系", element("p", lab.contact));
    const fontCredit = element("p", "本站使用鸿蒙黑体（HarmonyOS Sans）。");
    fontCredit.append(" © 2021 Huawei Device Co., Ltd. ", link("查看字体许可全文", "assets/fonts/LICENSE.txt"));
    indexSection("字体许可", fontCredit);
  } else {
    const hero = heading(lab.name, lab.homeIntro || lab.intro);
    hero.className += " home-hero";
    if (lab.name.startsWith("StackFarm")) {
      hero.querySelector("h1").replaceChildren(
        element("span", "StackFarm"),
        element("span", lab.name.slice("StackFarm".length))
      );
    }
    const actions = element("div", "", "hero-actions");
    actions.append(
      link("探索研发项目", "#research", "hero-action primary"),
      link("查看竞赛成果", "#publications", "hero-action")
    );
    const heroContent = element("div", "", "hero-content");
    heroContent.append(...hero.children, actions);
    hero.append(heroContent);
    const highlights = element("div", "", "highlights");
    const features = [
      ["竞赛成果", "从中国软件杯到大学生计算机设计大赛，浏览实验室团队的参赛记录与获奖成果。", "查看竞赛成果", "#publications", "awards"],
      ["研发项目", "从智能文档处理、开源 AI 教学到物联网与智慧农业，了解实验室的研发方向与项目进展。", "浏览研发项目", "#research", "software"],
      ["实验室团队", "认识实验室的指导教师和各项目组成员，查看成员年级与联系方式。", "认识团队", "#people", "team"]
    ];
    for (const [title, description, label, href, artwork] of features) {
      const feature = element("section", "", "feature");
      const picture = featureCarousel(title, artwork);
      const copy = element("div", "", "feature-copy");
      copy.append(element("h2", title), element("p", description), link(label + " →", href, "feature-link"));
      feature.append(picture, copy);
      highlights.append(feature);
    }
    const explore = element("button", "", "scroll-cue");
    explore.type = "button";
    explore.setAttribute("aria-label", "向下浏览实验室亮点");
    explore.addEventListener("click", () => {
      highlights.scrollIntoView({ behavior: reducedMotion.matches ? "instant" : "smooth" });
      highlights.querySelector("a")?.focus({ preventScroll: true });
    });
    hero.append(explore);
    main.append(highlights);
    indexSection("近期动态", list(homeNews.slice(0, 3), "暂无动态。", true), "#news");
  }
}

for (const item of document.querySelectorAll("[data-name]")) item.textContent = lab.name;
const siteHeader = document.querySelector(".site-header");
if (siteHeader && typeof ResizeObserver === "function") {
  const resizeHeader = () => {
    main.style.setProperty("--site-header-height", siteHeader.getBoundingClientRect().height + "px");
  };
  resizeHeader();
  new ResizeObserver(resizeHeader).observe(siteHeader);
}
const navRoutes = navLinks.map(item => item.hash.slice(1));
let navigationOverlay;
let navigationAnimation;
// Use artwork rendered from the original fonts only until both weights arrive.
// Unknown or edited copy always displays its actual text.
function prepareFirstPaint() {
  const root = document.documentElement;
  if (!root.classList.contains("font-pending") && !root.classList.contains("preview-type")) return;
  if (window.homeType && CSS.supports("mask-image", "linear-gradient(black, black)")) {
    for (const node of document.querySelectorAll(".masthead strong, .masthead small, .masthead nav a, #main .home-hero h1 span, #main .hero-action, #main .home-hero p")) {
      const layouts = window.homeType[node.textContent];
      if (!layouts) continue;
      layouts.forEach(({ width, height, mask }, index) => {
        node.style.setProperty("--art-" + index, "url(" + mask + ")");
        node.style.setProperty("--width-" + index, width + "em");
        node.style.setProperty("--height-" + index, height + "em");
      });
      node.classList.add("type-preview");
    }
    root.classList.add("preview-type");
  }
  window.revealPage?.();
}

if ("scrollRestoration" in history) history.scrollRestoration = "manual";
let navigationVersion = 0;
async function navigate() {
  const route = location.hash.slice(1) || "home";
  if (route === "main" && main.dataset.page) return;
  if (route.startsWith("news/") && main.dataset.page === "news") archivePosition = rememberArchive();
  else if (route !== "news" || !main.dataset.page?.startsWith("news/")) archivePosition = undefined;
  const version = ++navigationVersion;
  main.setAttribute("aria-busy", "true");
  try {
    if (!initialContent || (route !== "home" && route !== "main")) await prepareRoute(route);
  } catch {
    if (version !== navigationVersion) return;
    if ((route === "home" || route === "main") && !main.dataset.page) return;
    main.replaceChildren();
    heading("页面暂无法加载", "请刷新页面后重试。");
    return;
  } finally {
    if (version === navigationVersion) main.removeAttribute("aria-busy");
  }
  if (version !== navigationVersion) return;
  if (route === "main") {
    render("home");
    return;
  }
  document.querySelector(".news-viewer[open]")?.close();
  navigationAnimation?.cancel();
  navigationOverlay?.remove();
  const from = navRoutes.indexOf(main.dataset.page);
  const to = navRoutes.indexOf(route);
  const slide = from >= 0 && to >= 0 && from !== to && !reducedMotion.matches && typeof main.animate === "function";
  if (slide) {
    const overlay = element("div", "", "navigation-overlay");
    overlay.inert = true;
    overlay.setAttribute("aria-hidden", "true");
    const track = element("div", "", "navigation-track");
    const direction = Math.sign(to - from);
    const distance = compactEffects.matches ? 1 : Math.abs(to - from);
    const addPanel = ({ offset = 0, font, keepOriginal = false } = {}) => {
      const panel = element("div", "", "navigation-panel");
      const snapshot = main.cloneNode(keepOriginal);
      if (!keepOriginal) snapshot.append(...main.childNodes);
      snapshot.removeAttribute("id");
      snapshot.style.marginTop = offset + "px";
      if (font) snapshot.style.fontFamily = font;
      panel.append(snapshot);
      track.append(panel);
    };
    const headerBottom = siteHeader?.getBoundingClientRect().bottom ?? 0;
    addPanel({
      offset: main.getBoundingClientRect().top - Math.max(0, headerBottom),
      font: getComputedStyle(main).fontFamily
    });
    if (!compactEffects.matches) {
      for (let index = from + direction; index !== to; index += direction) {
        render(navRoutes[index], 8);
        addPanel();
      }
    }
    render(route);
    addPanel({ keepOriginal: true });
    if (direction < 0) track.replaceChildren(...Array.from(track.children).reverse());
    overlay.append(track);
    document.body.append(overlay);
    navigationOverlay = overlay;
    const positions = ["translateX(0)", `translateX(-${distance * 100}%)`];
    if (direction < 0) positions.reverse();
    const animation = track.animate(positions.map(transform => ({ transform })), {
      duration: Math.min(850, 360 + (distance - 1) * 130),
      easing: "cubic-bezier(.45,0,.25,1)",
      fill: "both"
    });
    navigationAnimation = animation;
    const removeOverlay = () => {
      overlay.remove();
      if (navigationOverlay === overlay) navigationOverlay = undefined;
      if (navigationAnimation === animation) navigationAnimation = undefined;
    };
    animation.finished.then(removeOverlay, removeOverlay);
  } else {
    render(route);
  }
  prepareFirstPaint();
  const selected = navLinks.findIndex(item => item.hasAttribute("aria-current"));
  const nav = siteHeader.querySelector("nav");
  nav.style.setProperty("--selected", Math.max(0, selected));
  window.scrollTo(0, route === "news" ? archivePosition?.y || 0 : 0);
  if (slide) navigationOverlay.style.top = Math.max(0, siteHeader?.getBoundingClientRect().bottom ?? 0) + "px";
  main.focus({ preventScroll: true });
}
window.addEventListener("hashchange", navigate);
navigate();

// Leave edge swipes to the browser and vertical gestures to native scrolling.
let sectionSwipe;
document.addEventListener("touchstart", event => {
  sectionSwipe = undefined;
  if (!compactEffects.matches || event.touches.length !== 1 || navigationAnimation ||
      main.hasAttribute("aria-busy") || window.visualViewport?.scale > 1 ||
      event.target.closest("dialog, input, textarea, select, button, [contenteditable]")) return;
  const touch = event.touches[0];
  if (touch.clientX < 24 || touch.clientX > innerWidth - 24) return;
  const index = navLinks.findIndex(link => link.hasAttribute("aria-current"));
  if (index >= 0) sectionSwipe = { x: touch.clientX, y: touch.clientY, index, version: navigationVersion };
}, { passive: true });

document.addEventListener("touchmove", event => {
  if (!sectionSwipe) return;
  const touch = event.touches[0];
  const dx = Math.abs(touch.clientX - sectionSwipe.x);
  const dy = Math.abs(touch.clientY - sectionSwipe.y);
  if (dy > 12 && dy > dx) sectionSwipe = undefined;
}, { passive: true });

document.addEventListener("touchcancel", () => { sectionSwipe = undefined; });
document.addEventListener("touchend", event => {
  const start = sectionSwipe;
  sectionSwipe = undefined;
  if (!start || event.touches.length || start.version !== navigationVersion ||
      !window.getSelection()?.isCollapsed) return;
  const touch = event.changedTouches[0];
  const dx = touch.clientX - start.x;
  const dy = touch.clientY - start.y;
  const threshold = Math.min(90, Math.max(50, innerWidth * .15));
  if (Math.abs(dx) < threshold || Math.abs(dx) < Math.abs(dy) * 1.6) return;
  const next = navRoutes[start.index + (dx < 0 ? 1 : -1)];
  if (!next) return;
  if (event.cancelable) event.preventDefault();
  location.hash = next;
}, { passive: false });

const theme = document.querySelector(".theme");
function updateThemeButton(mode) {
  const dark = mode === "dark";
  theme.dataset.theme = dark ? "dark" : "light";
  theme.setAttribute("aria-pressed", String(dark));
  theme.setAttribute("aria-label", dark ? "切换到浅色模式" : "切换到深色模式");
}
theme.addEventListener("click", async () => {
  theme.disabled = true;
  const root = document.documentElement;
  const nextTheme = root.dataset.theme === "dark" ? "light" : "dark";
  updateThemeButton(nextTheme);
  const apply = () => { root.dataset.theme = nextTheme; };
  if (reducedMotion.matches || !document.startViewTransition) {
    apply();
    theme.disabled = false;
    return;
  }

  navigationAnimation?.cancel();
  navigationOverlay?.remove();
  const bounds = theme.getBoundingClientRect();
  const x = bounds.left + bounds.width / 2;
  const y = bounds.top + bounds.height / 2;
  const radius = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))) + 2;
  root.style.setProperty("--theme-origin", x + "px " + y + "px");
  root.style.setProperty("--theme-radius", radius + "px");
  let transition;
  const skip = () => transition?.skipTransition();
  try {
    transition = document.startViewTransition(apply);
    window.addEventListener("scroll", skip, { passive: true });
    window.addEventListener("resize", skip);
    window.addEventListener("hashchange", skip);
    await transition.finished;
  } finally {
    window.removeEventListener("scroll", skip);
    window.removeEventListener("resize", skip);
    window.removeEventListener("hashchange", skip);
    apply();
    root.style.removeProperty("--theme-origin");
    root.style.removeProperty("--theme-radius");
    theme.disabled = false;
  }
});
updateThemeButton(document.documentElement.dataset.theme);
theme.hidden = false;

// Keep the background moving while Three.js loads or WebGL is unavailable.
function startSkyPreview() {
  const canvas = element("canvas", "", "theme-particles");
  canvas.setAttribute("aria-hidden", "true");
  const context = canvas.getContext("2d");
  if (!context) return () => {};
  document.body.prepend(canvas);
  const points = Array.from({ length: compactEffects.matches ? 240 : 600 }, () => ({
    x: Math.random(), y: Math.random(), size: .45 + Math.random() ** 3 * 1.4
  }));
  let frame;
  let last = -Infinity;
  function draw(time) {
    frame = requestAnimationFrame(draw);
    if (time - last < 40) return;
    last = time;
    if (canvas.width !== innerWidth || canvas.height !== innerHeight) {
      canvas.width = innerWidth;
      canvas.height = innerHeight;
    }
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#fff";
    for (const point of points) {
      const travel = time * .012 * point.size;
      const x = (point.x * canvas.width + travel) % canvas.width;
      const y = (point.y * canvas.height + travel * .3) % canvas.height;
      context.globalAlpha = .32 * point.size;
      context.beginPath();
      context.arc(x, y, point.size, 0, Math.PI * 2);
      context.fill();
    }
  }
  draw(performance.now());
  return () => {
    cancelAnimationFrame(frame);
    canvas.remove();
  };
}

function startStarfield() {
  if (!window.THREE) return;
  const starfield = element("canvas", "", "theme-particles");
  starfield.setAttribute("aria-hidden", "true");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: starfield, alpha: true, depth: false, stencil: false,
      powerPreference: "low-power", failIfMajorPerformanceCaveat: true
    });
  } catch {
    return;
  }
  document.body.prepend(starfield);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 1800);
  camera.position.z = 220;

  const desktopStarCount = 8400;
  const mobileStarCount = 3200;
  const positions = new Float32Array(desktopStarCount * 3);
  for (let index = 0; index < positions.length; index++) {
    positions[index] = (Math.random() - 0.5) * 1200;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  // Vary brightness once per star, keeping the whole field in one draw call.
  const brightness = new Float32Array(desktopStarCount);
  for (let i = 0; i < brightness.length; i++) {
    brightness[i] = 0.35 + 0.55 * Math.random() ** 2;
  }
  geometry.setAttribute("brightness", new THREE.BufferAttribute(brightness, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { viewportHeight: { value: 1 }, pixelRatio: { value: 1 } },
    vertexShader: `
      attribute float brightness;
      uniform float viewportHeight;
      uniform float pixelRatio;
      varying float intensity;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        float depth = max(1.0, -view.z);
        float size = viewportHeight * (0.52 + 0.34 * brightness) / depth;
        gl_PointSize = clamp(size, 1.15, 5.0) * pixelRatio;
        intensity = brightness * smoothstep(12.0, 95.0, depth);
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: `
      varying float intensity;
      void main() {
        vec2 offset = gl_PointCoord - 0.5;
        float r2 = dot(offset, offset);
        float glow = 1.0 - smoothstep(0.015, 0.25, r2);
        gl_FragColor = vec4(1.0, 1.0, 1.0, intensity * glow);
      }
    `
  });
  const stars = new THREE.Points(geometry, material);
  scene.add(stars);

  let frame;
  let previousFrame;
  function animate(time) {
    frame = requestAnimationFrame(animate);
    const interval = time - (previousFrame ?? time);
    if (compactEffects.matches && previousFrame !== undefined && interval < 1000 / 30 - 1) return;
    const elapsed = Math.min(interval, 64);
    previousFrame = time;
    stars.rotation.y += 0.0012 * elapsed * 60 / 1000;
    stars.rotation.x += 0.0004 * elapsed * 60 / 1000;
    renderer.render(scene, camera);
  }
  let contextLost = false;
  function syncAnimation() {
    cancelAnimationFrame(frame);
    previousFrame = undefined;
    if (contextLost || document.hidden) return;
    renderer.render(scene, camera);
    if (!reducedMotion.matches) frame = requestAnimationFrame(animate);
  }
  let previousWidth, previousHeight, previousRatio, previousCount;
  function resizeStarfield() {
    const width = Math.max(1, starfield.clientWidth);
    const height = Math.max(1, starfield.clientHeight);
    const ratio = Math.min(window.devicePixelRatio || 1, compactEffects.matches ? 1 : 1.5);
    const count = compactEffects.matches ? mobileStarCount : desktopStarCount;
    if (width === previousWidth && height === previousHeight && ratio === previousRatio && count === previousCount) return;
    previousWidth = width;
    previousHeight = height;
    previousRatio = ratio;
    previousCount = count;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    material.uniforms.viewportHeight.value = height;
    material.uniforms.pixelRatio.value = ratio;
    geometry.setDrawRange(0, count);
    renderer.setDrawingBufferSize(width, height, ratio);
    syncAnimation();
  }
  let pendingResize;
  function scheduleResize() {
    if (pendingResize) return;
    pendingResize = requestAnimationFrame(() => {
      pendingResize = undefined;
      resizeStarfield();
    });
  }
  starfield.addEventListener("webglcontextlost", () => {
    contextLost = true;
    cancelAnimationFrame(frame);
  });
  starfield.addEventListener("webglcontextrestored", () => {
    contextLost = false;
    syncAnimation();
  });
  window.addEventListener("resize", scheduleResize);
  compactEffects.addEventListener("change", scheduleResize);
  document.addEventListener("visibilitychange", syncAnimation);
  reducedMotion.addEventListener("change", syncAnimation);
  resizeStarfield();
  return true;
}

let stopSkyPreview;
let skyReady = false;
function loadStarfield() {
  stopSkyPreview?.();
  if (reducedMotion.matches || skyReady) return;
  stopSkyPreview = startSkyPreview();
  loadScript("three-r128.min.js").then(() => {
    if (reducedMotion.matches || skyReady) return;
    if (startStarfield()) {
      skyReady = true;
      stopSkyPreview();
      reducedMotion.removeEventListener("change", loadStarfield);
    }
  }).catch(() => { /* Keep the canvas animation. */ });
}
reducedMotion.addEventListener("change", loadStarfield);
loadStarfield();
