(() => {
  "use strict";
  const $ = (selector, root = document) => root.querySelector(selector);
  const byId = (id) => document.getElementById(id);
  const projectDialog = byId("projectDialog");
  const loginDialog = byId("loginDialog");
  const adminDialog = byId("adminDialog");
  const uploadDialog = byId("uploadDialog");
  const gallery = byId("projectGallery");
  let projects = [];
  let activeProject = null;
  let activeImage = 0;
  let previewUrls = [];
  let toastTimer = 0;

  const kindLabel = (project) => project.type === "website" ? "Sayt / platforma" : "Dastur / ilova";

  async function api(url, options = {}) {
    const response = await fetch(url, { credentials: "same-origin", ...options });
    let payload = {};
    try { payload = await response.json(); } catch {}
    if (!response.ok) throw new Error(payload.error || `So‘rov bajarilmadi (${response.status}).`);
    return payload;
  }

  function showToast(message) {
    const toast = byId("toast");
    toast.textContent = message;
    toast.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("visible"), 3200);
  }

  function appendIconText(container, label) {
    const text = document.createElement("span");
    text.textContent = label;
    container.append(text);
  }

  function renderProjects(items) {
    projects = items;
    gallery.replaceChildren();
    byId("galleryError").hidden = true;
    byId("projectCount").textContent = `${items.length} ta loyiha`;
    byId("galleryEmpty").hidden = items.length > 0;
    if (!items.length) return;

    const fragment = document.createDocumentFragment();
    for (const project of items) {
      const card = document.createElement("article");
      card.className = "gallery-card";
      const open = document.createElement("button");
      open.className = "gallery-card-open";
      open.type = "button";
      open.setAttribute("aria-label", `${project.title} loyihasi haqida batafsil`);
      const cover = document.createElement("div");
      cover.className = "gallery-cover";
      if (project.screenshots.length) {
        const image = document.createElement("img");
        image.src = project.screenshots[0];
        image.alt = `${project.title} loyihasidan skrinshot`;
        image.loading = "lazy";
        cover.append(image);
      } else {
        const fallback = document.createElement("span");
        fallback.className = "gallery-cover-fallback";
        fallback.textContent = "</>";
        cover.append(fallback);
      }
      const type = document.createElement("span");
      type.className = "gallery-cover-type";
      type.textContent = kindLabel(project);
      cover.append(type);
      const content = document.createElement("div");
      content.className = "gallery-card-content";
      const title = document.createElement("h2");
      title.textContent = project.title;
      const description = document.createElement("p");
      description.textContent = project.description;
      const meta = document.createElement("div");
      meta.className = "gallery-card-meta";
      const count = document.createElement("span");
      count.textContent = project.screenshots.length ? `${project.screenshots.length} ta skrinshot` : "Tafsilotlar";
      const action = document.createElement("strong");
      action.textContent = project.hasDownload ? "Yuklab olish →" : project.actionUrl ? "Saytni ochish →" : "Tafsilotlar →";
      meta.append(count, action);
      content.append(title, description, meta);
      open.append(cover, content);
      open.addEventListener("click", () => showProject(project));
      card.append(open);
      fragment.append(card);
    }
    gallery.append(fragment);
  }

  async function loadGallery() {
    byId("galleryError").hidden = true;
    byId("galleryEmpty").hidden = true;
    byId("projectCount").textContent = "Loyihalar yuklanmoqda…";
    try {
      const payload = await api("/api/projects");
      renderProjects(Array.isArray(payload.projects) ? payload.projects : []);
    } catch (error) {
      try {
        const response = await fetch("./data/projects.json");
        if (!response.ok) throw new Error(`Loyihalar fayli yuklanmadi (${response.status}).`);
        const items = await response.json();
        const projects = items.map((project) => ({
          id: project.id,
          title: project.title,
          type: project.type,
          description: project.description,
          siteUrl: project.siteUrl || null,
          hasDownload: Boolean(project.file || project.downloadUrl),
          downloadName: project.file?.downloadName || null,
          screenshots: (project.screenshots || []).map((image) => `./uploads/${project.id}/${encodeURIComponent(image.diskName)}`),
          actionUrl: (project.downloadUrl || project.file)
            ? `/api/files/${project.id}/download`
            : (project.siteUrl || null),
        }));
        byId("adminEntry").hidden = true;
        renderProjects(projects);
      } catch (staticError) {
        byId("projectCount").textContent = "Loyihalar yuklanmadi";
        byId("galleryErrorText").textContent = `Server API yoki statik loyiha fayli mavjud emas. Tafsilot: ${staticError.message || error.message}`;
        byId("galleryError").hidden = false;
      }
    }
  }

  function drawGalleryImage() {
    if (!activeProject || !activeProject.screenshots.length) return;
    const images = activeProject.screenshots;
    activeImage = (activeImage + images.length) % images.length;
    const image = byId("galleryImage");
    image.src = images[activeImage];
    image.alt = `${activeProject.title} — ${activeImage + 1}-skrinshot`;
    byId("galleryPosition").textContent = `${activeImage + 1} / ${images.length}`;
    byId("galleryThumbnails").querySelectorAll(".gallery-thumb").forEach((thumb, index) => {
      thumb.classList.toggle("active", index === activeImage);
      thumb.setAttribute("aria-current", index === activeImage ? "true" : "false");
    });
  }

  function showProject(project) {
    activeProject = project;
    activeImage = 0;
    byId("detailKind").textContent = kindLabel(project);
    byId("detailTitle").textContent = project.title;
    byId("detailDescription").textContent = project.description;
    const action = byId("detailAction");
    action.href = project.actionUrl || "#";
    action.hidden = !project.actionUrl;
    action.removeAttribute("download");
    if (project.hasDownload) {
      action.textContent = "Yuklab olib ko‘rib ishlatish";
      action.target = "_self";
      action.rel = "nofollow";
    } else {
      action.textContent = "Saytni ochib ko‘rish";
      action.target = "_blank";
      action.rel = "noopener noreferrer";
    }

    const images = project.screenshots || [];
    byId("detailGallery").hidden = images.length === 0;
    byId("detailNoImages").hidden = images.length > 0;
    const thumbnails = byId("galleryThumbnails");
    thumbnails.replaceChildren();
    byId("galleryPrev").hidden = images.length < 2;
    byId("galleryNext").hidden = images.length < 2;
    images.forEach((src, index) => {
      const button = document.createElement("button");
      button.className = `gallery-thumb${index === 0 ? " active" : ""}`;
      button.type = "button";
      button.setAttribute("aria-label", `${index + 1}-skrinshotni ko‘rish`);
      const image = document.createElement("img");
      image.src = src;
      image.alt = "";
      image.loading = "lazy";
      button.append(image);
      button.addEventListener("click", () => { activeImage = index; drawGalleryImage(); });
      thumbnails.append(button);
    });
    if (images.length) drawGalleryImage();
    projectDialog.showModal();
  }

  byId("galleryPrev").addEventListener("click", () => { activeImage -= 1; drawGalleryImage(); });
  byId("galleryNext").addEventListener("click", () => { activeImage += 1; drawGalleryImage(); });
  document.addEventListener("keydown", (event) => {
    if (!projectDialog.open) return;
    if (event.key === "ArrowLeft") { activeImage -= 1; drawGalleryImage(); }
    if (event.key === "ArrowRight") { activeImage += 1; drawGalleryImage(); }
  });

  function showMessage(element, message, success = false) {
    element.textContent = message;
    element.classList.toggle("success", success);
  }

  function openDialog(dialog) {
    if (!dialog.open) dialog.showModal();
  }

  document.querySelectorAll("[data-close]").forEach((button) => {
    button.addEventListener("click", () => byId(button.dataset.close)?.close());
  });
  [projectDialog, loginDialog, adminDialog, uploadDialog].forEach((dialog) => {
    dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
  });

  byId("adminEntry").addEventListener("click", async () => {
    showMessage(byId("loginMessage"), "");
    try {
      const session = await api("/api/admin/session");
      if (session.authenticated) await openAdminPanel();
      else openDialog(loginDialog);
    } catch {
      showMessage(byId("loginMessage"), "Server ishga tushmagan. start-server.bat faylini oching.");
      openDialog(loginDialog);
    }
  });

  byId("loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = event.currentTarget.elements.password;
    const submit = event.currentTarget.querySelector("button[type=submit]");
    submit.disabled = true;
    showMessage(byId("loginMessage"), "Tekshirilmoqda…");
    try {
      await api("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: input.value }) });
      input.value = "";
      loginDialog.close();
      await openAdminPanel();
    } catch (error) {
      showMessage(byId("loginMessage"), error.message);
    } finally {
      submit.disabled = false;
    }
  });

  async function loadAdminList() {
    const list = byId("adminList");
    list.replaceChildren();
    try {
      const payload = await api("/api/admin/projects");
      const items = payload.projects || [];
      byId("adminCount").textContent = `${items.length} ta loyiha galereyada chop etilgan`;
      if (!items.length) {
        const empty = document.createElement("p");
        empty.className = "admin-empty";
        empty.textContent = "Hozircha loyiha yo‘q. Yangi ishni yuklash tugmasini bosing.";
        list.append(empty);
        return;
      }
      for (const project of items) {
        const row = document.createElement("div");
        row.className = "admin-project-row";
        const info = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = project.title;
        const meta = document.createElement("span");
        meta.textContent = `${kindLabel(project)} · ${project.screenshots.length} ta skrinshot`;
        info.append(title, meta);
        const state = document.createElement("span");
        state.className = "admin-project-state";
        state.textContent = project.downloadSource === "google-drive"
          ? "Google Drive havolasi biriktirilgan"
          : project.hasDownload ? "Server fayli biriktirilgan" : "Sayt manzili biriktirilgan";
        const actions = document.createElement("div");
        actions.className = "admin-project-actions";
        if (project.type === "software") {
          const drive = document.createElement("button");
          drive.className = "admin-delete-button admin-drive-button";
          drive.type = "button";
          drive.textContent = project.downloadSource === "google-drive" ? "Drive havolasini almashtirish" : "Drive’ga o‘tkazish";
          drive.addEventListener("click", async () => {
            const driveUrl = window.prompt("Drive faylining ulashish havolasini kiriting. Fayl ruxsati “Anyone with the link” → “Viewer” bo‘lsin.");
            if (driveUrl === null || !driveUrl.trim()) return;
            drive.disabled = true;
            try {
              await api(`/api/admin/projects/${encodeURIComponent(project.id)}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ driveUrl: driveUrl.trim() }),
              });
              await loadGallery();
              await loadAdminList();
              showToast(`“${project.title}” endi saytingiz manzili orqali yuklanadi.`);
            } catch (error) {
              showToast(error.message);
              drive.disabled = false;
            }
          });
          actions.append(drive);
          if (project.downloadSource === "google-drive" && project.file) {
            const restore = document.createElement("button");
            restore.className = "admin-delete-button";
            restore.type = "button";
            restore.textContent = "Server nusxasiga qaytish";
            restore.addEventListener("click", async () => {
              restore.disabled = true;
              try {
                await api(`/api/admin/projects/${encodeURIComponent(project.id)}`, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ driveUrl: "" }),
                });
                await loadGallery();
                await loadAdminList();
                showToast(`“${project.title}” server nusxasidan yuklanadi.`);
              } catch (error) {
                showToast(error.message);
                restore.disabled = false;
              }
            });
            actions.append(restore);
          }
        }
        const remove = document.createElement("button");
        remove.className = "admin-delete-button";
        remove.type = "button";
        remove.textContent = "O‘chirish";
        remove.setAttribute("aria-label", `“${project.title}” loyihasini o‘chirish`);
        remove.addEventListener("click", async () => {
          const confirmed = window.confirm(`“${project.title}” loyihasini galereyadan o‘chirasizmi? Serverga yuklangan fayllar ham o‘chadi. Drive’dagi asl fayl o‘z joyida qoladi.`);
          if (!confirmed) return;
          remove.disabled = true;
          try {
            await api(`/api/admin/projects/${encodeURIComponent(project.id)}`, { method: "DELETE" });
            await loadGallery();
            await loadAdminList();
            showToast(`“${project.title}” loyiha o‘chirildi.`);
          } catch (error) {
            showToast(error.message);
            remove.disabled = false;
          }
        });
        actions.append(state, remove);
        row.append(info, actions);
        list.append(row);
      }
    } catch (error) {
      byId("adminCount").textContent = error.message;
      if (error.message.includes("qayta kiring")) {
        adminDialog.close();
        openDialog(loginDialog);
      }
    }
  }

  async function openAdminPanel() {
    await loadAdminList();
    openDialog(adminDialog);
  }

  byId("openUpload").addEventListener("click", () => {
    byId("uploadForm").reset();
    showMessage(byId("uploadMessage"), "");
    clearPreviews();
    toggleTypeFields();
    adminDialog.close();
    uploadDialog.showModal();
  });

  byId("adminLogout").addEventListener("click", async () => {
    try { await api("/api/admin/logout", { method: "POST" }); } catch {}
    adminDialog.close();
    showToast("Admin paneldan chiqdingiz.");
  });

  function toggleTypeFields() {
    const website = byId("projectType").value === "website";
    const drive = byId("softwareStorage").value === "drive";
    byId("websiteFields").hidden = !website;
    byId("softwareFields").hidden = website;
    byId("softwareStorage").disabled = website;
    byId("softwareUploadFields").hidden = website || drive;
    byId("softwareDriveFields").hidden = website || !drive;
    byId("siteUrl").required = website;
    byId("driveUrl").required = !website && drive;
    byId("driveUrl").disabled = website || !drive;
    byId("projectFile").required = !website && !drive;
    byId("projectFile").disabled = website || drive;
    byId("siteUrl").disabled = !website;
  }
  byId("projectType").addEventListener("change", toggleTypeFields);
  byId("softwareStorage").addEventListener("change", toggleTypeFields);
  toggleTypeFields();

  function clearPreviews() {
    for (const url of previewUrls) URL.revokeObjectURL(url);
    previewUrls = [];
    byId("uploadPreviews").replaceChildren();
  }

  byId("screenshots").addEventListener("change", (event) => {
    clearPreviews();
    const files = [...event.currentTarget.files];
    if (files.length > 12) {
      showMessage(byId("uploadMessage"), "Eng ko‘pi bilan 12 ta skrinshot tanlang.");
      event.currentTarget.value = "";
      return;
    }
    for (const file of files) {
      const url = URL.createObjectURL(file);
      previewUrls.push(url);
      const item = document.createElement("div");
      item.className = "preview-item";
      const image = document.createElement("img");
      image.src = url;
      image.alt = file.name;
      const name = document.createElement("span");
      name.textContent = file.name;
      item.append(image, name);
      byId("uploadPreviews").append(item);
    }
    showMessage(byId("uploadMessage"), files.length ? `${files.length} ta skrinshot tanlandi. Galereya tartibi fayl tanlangan tartib bo‘yicha saqlanadi.` : "");
  });

  byId("uploadForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector(".upload-submit");
    submit.disabled = true;
    submit.textContent = "Saqlanmoqda…";
    showMessage(byId("uploadMessage"), "Loyiha ma’lumotlari saqlanmoqda. Iltimos, kuting…");
    try {
      const response = await api("/api/admin/projects", { method: "POST", body: new FormData(form) });
      uploadDialog.close();
      clearPreviews();
      await loadGallery();
      showToast(`“${response.project.title}” galereyaga qo‘shildi.`);
      await openAdminPanel();
    } catch (error) {
      showMessage(byId("uploadMessage"), error.message);
    } finally {
      submit.disabled = false;
      submit.innerHTML = "Saqlash va galereyaga chiqarish";
    }
  });

  byId("retryGallery").addEventListener("click", loadGallery);
  byId("projectsYear").textContent = new Date().getFullYear();
  loadGallery();
})();
