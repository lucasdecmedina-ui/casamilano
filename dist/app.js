import { config } from "./config.js";
import {
  demo, storeKey, slots, slotCode, signedIn, signIn, signOut,
  getFurniture, listFurniture, saveFurniture,
} from "./data.js";

const app = document.querySelector("#app");
const editor = document.querySelector("#editor");
const form = document.querySelector("#furniture-form");
const editorStatus = document.querySelector("#editor-status");
const variantList = document.querySelector("#variants");
const galleryList = document.querySelector("#gallery");
const addVariant = document.querySelector("#add-variant");
const navigation = document.querySelector("#navigation");
const signOutButton = document.querySelector("#sign-out");
const params = new URLSearchParams(location.search);
const editableFields = ["name", "category", "factory", "model", "size", "price_code", "notes"];
let rows = [];
let editing;
let saving = false;
let renderVersion = 0;
let message = "";

function element(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}

function button(label, className, action) {
  const node = element("button", className, label);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}

function link(label, className, href) {
  const node = element("a", className, label);
  node.href = href;
  return node;
}

function furnitureUrl(slot) {
  const url = new URL(config.catalogUrl || location.pathname, location.origin);
  url.search = "";
  url.searchParams.set("ficha", slotCode(slot));
  url.hash = "";
  return url.href;
}

function intro(title, description, action) {
  const heading = element("section", "intro");
  const copy = element("div");
  copy.append(element("h1", "", title), element("p", "lede", description));
  heading.append(copy);
  if (action) heading.append(action);
  return heading;
}

function notice() {
  return element("p", "notice", "Demonstração. As fichas de teste ficam neste navegador. Para abrir os mesmos dados em outros celulares, conecte o Supabase.");
}

function metric(value, label) {
  const card = element("div", "metric");
  card.append(element("strong", "", value), element("span", "", label));
  return card;
}

function showCatalog() {
  const free = slots.length - rows.length;
  const heading = intro("Móveis", "Cadastre as peças e conecte cada uma à sua etiqueta.", button("+ Cadastrar novo", "primary", () => openEditor()));
  heading.querySelector("button").disabled = !free;
  const summary = element("section", "summary");
  summary.append(metric(rows.length, "Móveis cadastrados"), metric(free, "Etiquetas livres"));
  const panel = element("section", "panel");
  const panelHead = element("div", "panel-head");
  const search = element("input", "search");
  search.type = "search";
  search.placeholder = "Buscar móvel ou etiqueta";
  search.setAttribute("aria-label", "Buscar móvel ou etiqueta");
  search.hidden = !rows.length;
  const results = element("div");
  panelHead.append(element("h2", "", "Catálogo"), search);
  panel.append(panelHead, results);
  if (!rows.length) {
    const empty = element("div", "empty-state");
    const mark = element("div", "empty-mark", "⊞");
    mark.setAttribute("aria-hidden", "true");
    empty.append(mark, element("h2", "", "Seu catálogo começa aqui"),
      element("p", "", "Cadastre o primeiro móvel com o que você já sabe. Os outros dados podem entrar depois."),
      button("Cadastrar primeiro móvel", "secondary", () => openEditor()));
    results.append(empty);
  } else {
    const normalize = (value) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");
    const update = () => {
      const query = normalize(search.value.trim());
      const matching = rows.filter((row) => normalize([slotCode(row.slot), row.name, row.category, row.factory, row.model].join(" ")).includes(query));
      results.replaceChildren(...matching.map(catalogItem));
      if (!matching.length) results.append(element("p", "empty-state", "Nenhum móvel encontrado."));
    };
    search.addEventListener("input", update);
    update();
  }
  const feedback = element("p", "toast", message);
  feedback.setAttribute("role", "status");
  feedback.hidden = !message;
  const examples = element("div", "demo-links");
  examples.append(link("Ver sofá", "button secondary demo-link", "?exemplo"),
    link("Ver mesa", "button secondary demo-link", "?exemplo=mesa"));
  app.replaceChildren(heading, ...(demo ? [notice(), examples] : []), feedback, summary, panel);
}

function catalogItem(row) {
  const item = element("article", "item");
  const label = element("div");
  label.append(element("strong", "item-title", row.name),
    element("span", "item-meta", [slotCode(row.slot), row.category, row.factory, row.model].filter(Boolean).join(" · ")));
  const actions = element("div", "row-actions");
  const view = link("Ver ficha", "button secondary", furnitureUrl(row.slot));
  view.target = "_blank";
  view.rel = "noopener";
  const edit = button("Editar", "plain", async () => {
    edit.disabled = true;
    try {
      const current = await getFurniture(row.slot);
      if (!current) throw new Error("A ficha não está disponível. Atualize o painel.");
      openEditor(current);
    } catch (error) {
      edit.after(element("span", "form-status", error.message));
    } finally {
      edit.disabled = false;
    }
  });
  actions.append(view, edit);
  item.append(label, actions);
  return item;
}

function appendVariant(variant = {}) {
  const row = element("div", "variant-row");
  const label = element("label", "", "Nome da cor");
  const name = element("input");
  name.dataset.field = "color-name";
  name.maxLength = 60;
  name.value = variant.name || "";
  name.required = true;
  name.placeholder = "Ex. Areia";
  label.append(name);
  const picker = element("label", "", "Cor");
  const color = element("input");
  color.type = "color";
  color.value = variant.hex || "#b9a88e";
  picker.append(color);
  const upload = element("label", "variant-photo", variant.photo ? "Trocar foto desta cor" : "Foto desta cor");
  const file = element("input");
  file.type = "file";
  file.accept = form.elements.cover.accept;
  upload.append(file);
  row.existingPhoto = variant.photo || "";
  row.append(label, picker, button("Tirar cor", "plain", () => {
    row.remove();
    addVariant.disabled = false;
  }), upload);
  variantList.append(row);
  addVariant.disabled = variantList.children.length >= 8;
}

function openEditor(row) {
  editing = row;
  form.reset();
  variantList.replaceChildren();
  galleryList.replaceChildren();
  galleryList.className = "existing-gallery";
  addVariant.disabled = false;
  editorStatus.textContent = "";
  document.querySelector("#editor-title").textContent = row ? "Editar móvel" : "Cadastrar novo";
  document.querySelector("#cover-status").textContent = row?.cover ? "Foto cadastrada. Escolha outra para substituir." : "Opcional. Você pode adicionar depois.";
  const slotField = form.elements.slot;
  const occupied = new Set(rows.map((item) => item.slot));
  const free = slots.filter((slot) => !occupied.has(slot));
  if (!row && !free.length) return;
  document.querySelector("#available-slots").replaceChildren(...free.map((slot) => new Option("", slotCode(slot))));
  slotField.readOnly = Boolean(row);
  slotField.value = slotCode(row?.slot ?? free[0]);
  document.querySelector("#slot-hint").textContent = row
    ? "Esta etiqueta já está vinculada ao móvel."
    : "Digite o código impresso ou cole o link do QR.";
  for (const key of editableFields) {
    form.elements[key].value = row?.[key] || "";
  }
  for (const [index, photo] of (row?.gallery ?? []).entries()) {
    if (!validImage(photo)) continue;
    const tile = element("div", "photo-tile");
    const image = element("img");
    image.src = photo;
    image.alt = "Foto adicional " + (index + 1);
    tile.photo = photo;
    const remove = button("Remover", "plain", () => tile.remove());
    remove.setAttribute("aria-label", "Remover foto adicional " + (index + 1));
    tile.append(image, remove);
    galleryList.append(tile);
  }
  for (const variant of row?.variants ?? []) appendVariant(variant);
  editor.showModal();
  form.elements.name.focus();
}

function readSlot(value) {
  const text = value.trim();
  if (/^https?:\/\//i.test(text)) {
    try {
      const scanned = new URL(text).searchParams.get("ficha");
      return scanned ? readSlot(scanned) : NaN;
    } catch {
      return NaN;
    }
  }
  return Number(/^(?:MIL[- ]?)?(\d{1,3})$/i.exec(text)?.[1]);
}

async function imageData(file, existing = "") {
  if (!file) return existing;
  if (file.size > 25 * 1024 * 1024) throw new Error("Escolha uma foto de até 25 MB.");
  let image;
  try {
    image = await createImageBitmap(file);
    const canvas = element("canvas");
    const scale = Math.min(1, 920 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const paint = canvas.getContext("2d", { alpha: false });
    paint.fillStyle = "#f5f3ed";
    paint.fillRect(0, 0, canvas.width, canvas.height);
    paint.drawImage(image, 0, 0, canvas.width, canvas.height);
    const compressed = canvas.toDataURL("image/webp", .73);
    if (compressed.length > 300_000 || !compressed.startsWith("data:image/webp;base64,")) {
      throw new Error("Arquivo muito grande ou navegador incompatível.");
    }
    return compressed;
  } catch {
    throw new Error("Não consegui preparar a imagem. Tente uma foto menor em JPG ou PNG.");
  } finally {
    image?.close();
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (saving) return;
  const name = form.elements.name.value.trim();
  if (!name || Array.from(variantList.children).some((row) => !row.querySelector("[data-field]").value.trim())) {
    editorStatus.textContent = "Preencha o nome do móvel e das cores que você adicionou.";
    return;
  }
  const slot = editing?.slot ?? readSlot(form.elements.slot.value);
  if (!slots.includes(slot)) {
    editorStatus.textContent = "Informe uma etiqueta de MIL-001 a MIL-100 ou cole o link do QR.";
    form.elements.slot.focus();
    return;
  }
  if (!editing && rows.some((row) => row.slot === slot)) {
    editorStatus.textContent = "Essa etiqueta já está vinculada a um móvel. Escolha uma etiqueta livre.";
    form.elements.slot.focus();
    return;
  }
  const photos = Array.from(form.elements.gallery.files);
  const gallery = Array.from(galleryList.children, (tile) => tile.photo);
  if (photos.length + gallery.length > 3) {
    editorStatus.textContent = "A ficha aceita até três fotos adicionais. Remova uma para adicionar outra.";
    return;
  }
  const submit = form.querySelector("[type=submit]");
  editorStatus.textContent = "";
  saving = true;
  submit.disabled = true;
  submit.textContent = "Salvando…";
  try {
    const entry = { slot };
    for (const key of editableFields) entry[key] = form.elements[key].value.trim();
    entry.cover = await imageData(form.elements.cover.files[0], editing?.cover);
    entry.gallery = gallery;
    for (const photo of photos) entry.gallery.push(await imageData(photo));
    entry.variants = [];
    for (const row of variantList.children) {
      entry.variants.push({
        name: row.querySelector("[data-field]").value.trim(),
        hex: row.querySelector("[type=color]").value,
        photo: await imageData(row.querySelector("[type=file]").files[0], row.existingPhoto),
      });
    }
    await saveFurniture(entry, editing?.updated_at);
    editor.close();
    message = "Ficha salva na etiqueta " + slotCode(entry.slot) + ".";
    await render();
  } catch (error) {
    editorStatus.textContent = error.message || "Não foi possível salvar.";
  } finally {
    saving = false;
    submit.disabled = false;
    submit.textContent = "Salvar ficha";
  }
});

addVariant.addEventListener("click", () => {
  appendVariant();
  variantList.lastElementChild.querySelector("[data-field]").focus();
});
for (const id of ["close-editor", "cancel-editor"]) {
  document.querySelector("#" + id).addEventListener("click", () => { if (!saving) editor.close(); });
}
editor.addEventListener("cancel", (event) => { if (saving) event.preventDefault(); });

function qrCanvas(href, code) {
  const qr = window.qrcode(0, "M");
  qr.addData(href);
  qr.make();
  const count = qr.getModuleCount();
  const cell = 6;
  const canvas = element("canvas");
  canvas.width = canvas.height = (count + 8) * cell;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "QR Code " + code);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#000";
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col)) ctx.fillRect((col + 4) * cell, (row + 4) * cell, cell, cell);
    }
  }
  return canvas;
}

function showLabels() {
  document.body.dataset.print = "";
  const controls = element("form", "sheet-controls");
  const sheet = element("section", "sheet-grid");
  sheet.setAttribute("aria-label", "Etiquetas para impressão");
  const status = element("p", "form-status");
  status.setAttribute("role", "status");
  const first = element("select");
  for (const slot of slots) first.add(new Option(slotCode(slot), slot));
  const count = element("input");
  count.type = "number";
  count.min = "1";
  count.max = String(slots.length);
  count.value = "3";
  count.required = true;
  const update = () => {
    count.max = String(slots.length - Number(first.value) + 1);
    if (Number(count.value) > Number(count.max)) count.value = count.max;
    if (!count.checkValidity()) {
      sheet.replaceChildren();
      print.disabled = true;
      return;
    }
    try {
      const items = slots.slice(Number(first.value) - 1, Number(first.value) - 1 + Number(count.value));
      sheet.replaceChildren(...items.map((slot) => {
        const code = slotCode(slot);
        const href = furnitureUrl(slot);
        const label = element("article", "label-card");
        const preview = link("", "", href);
        preview.target = "_blank";
        preview.rel = "noopener";
        preview.append(qrCanvas(href, code), element("strong", "", code));
        label.append(preview);
        return label;
      }));
      status.textContent = "";
      print.disabled = false;
    } catch {
      sheet.replaceChildren();
      status.textContent = "Não consegui gerar as etiquetas. Recarregue a página.";
      print.disabled = true;
    }
  };
  const startLabel = element("label", "", "Primeira etiqueta");
  startLabel.append(first);
  const countLabel = element("label", "", "Quantidade");
  countLabel.append(count);
  const print = button("Imprimir etiquetas", "primary", () => window.print());
  controls.append(startLabel, countLabel, print);
  first.addEventListener("change", update);
  count.addEventListener("input", update);
  controls.addEventListener("submit", (event) => event.preventDefault());
  app.replaceChildren(intro("Etiquetas", "Escolha um lote e imprima em A4. Você pode vincular os móveis depois."), ...(demo ? [notice()] : []), controls, status, sheet);
  update();
}

function showLogin() {
  const panel = element("section", "panel login");
  const loginForm = element("form");
  const emailLabel = element("label", "", "E-mail");
  const email = element("input");
  email.type = "email";
  email.autocomplete = "username";
  email.required = true;
  emailLabel.append(email);
  const passwordLabel = element("label", "", "Senha");
  const password = element("input");
  password.type = "password";
  password.autocomplete = "current-password";
  password.required = true;
  passwordLabel.append(password);
  const enter = element("button", "primary", "Entrar");
  const feedback = element("p", "form-status");
  feedback.setAttribute("role", "alert");
  loginForm.append(emailLabel, passwordLabel, feedback, enter);
  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    enter.disabled = true;
    feedback.textContent = "";
    try {
      await signIn(email.value, password.value);
      await render();
    } catch (error) {
      feedback.textContent = error.status === 400
        ? "Confira o e-mail e a senha."
        : "Não consegui abrir o painel. Tente novamente.";
    } finally {
      enter.disabled = false;
    }
  });
  panel.append(element("h1", "", "Painel da loja"), element("p", "lede", "Entre para cadastrar e editar os móveis."), loginForm);
  app.replaceChildren(panel);
}

const validImage = (value) => /^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(value || "");

const exampleFurniture = {
  name: "Sofá Lume",
  category: "Sofá",
  factory: "belmax",
  model: "Lume · 3 lugares",
  size: "230 × 96 × 83 cm",
  price_code: "2026540020",
  variants: [
    { name: "Areia", hex: "#bdad92", photo: "./demo/sofa-areia.jpg" },
    { name: "Verde oliva", hex: "#656a4e", photo: "./demo/sofa-oliva.jpg" },
    { name: "Terracota", hex: "#a05d46", photo: "./demo/sofa-terracota.jpg" },
  ],
};

const exampleTable = {
  name: "Mesa Siena",
  category: "Mesa de jantar",
  factory: "Estúdio Siena",
  model: "Siena · 6 lugares",
  size: "200 × 105 × 76 cm",
  price_code: "2026485020",
  notes: "Tampo oval com bordas suaves e duas bases ovais ripadas.",
  variants: [
    { name: "Carvalho natural", hex: "#ac7b52", photo: "./demo/mesa-carvalho.jpg" },
    { name: "Nogueira", hex: "#634231", photo: "./demo/mesa-nogueira.jpg" },
  ],
};

function showFurniture(code, row) {
  const card = element("article", "public-card" + (row ? " product-card" : ""));
  if (!row) {
    card.append(element("p", "slot-code", code), element("h1", "", "Ficha ainda não cadastrada"),
      element("p", "lede", "A etiqueta está pronta para ser vinculada a um móvel."));
    app.replaceChildren(card);
    return;
  }

  const visual = element("figure", "product-visual");
  const image = element("img");
  const missing = element("span");
  visual.append(image, missing);
  const sample = row === exampleFurniture || row === exampleTable;
  const hasPhoto = (photo) => validImage(photo) || (sample && row.variants.some((variant) => variant.photo === photo));
  const setPhoto = (photo, color) => {
    image.hidden = !hasPhoto(photo);
    missing.hidden = !image.hidden;
    if (image.hidden) {
      image.removeAttribute("src");
      missing.textContent = color ? "Sem foto para a cor " + color : "Foto ainda não cadastrada";
    } else {
      image.alt = row.name + (color ? " na cor " + color : "");
      image.src = photo;
    }
  };
  const variants = Array.isArray(row.variants) ? row.variants.filter((item) => item?.name && /^#[0-9a-f]{6}$/i.test(item.hex)) : [];
  const firstPhoto = variants.find((variant) => hasPhoto(variant.photo));
  const hasCover = hasPhoto(row.cover);
  const gallery = Array.isArray(row.gallery) ? row.gallery.filter(validImage) : [];
  const initial = hasCover ? row.cover : firstPhoto?.photo || gallery[0];
  setPhoto(initial, !hasCover ? firstPhoto?.name : "");
  const body = element("div", "product-body");
  if (code) body.append(element("p", "slot-code", code));
  body.append(element("h1", "", row.name));
  const strip = element("div", "photo-strip");
  if (gallery.length) {
    strip.setAttribute("role", "group");
    strip.setAttribute("aria-label", "Fotos do móvel");
    const photos = [...(hasCover ? [row.cover] : []), ...gallery];
    photos.forEach((photo, index) => {
      const thumb = element("img");
      thumb.src = photo;
      thumb.alt = "";
      const control = button("", "secondary", () => {
        clearSelection(swatchGroup, "Cores disponíveis");
        clearSelection(strip);
        control.setAttribute("aria-pressed", "true");
        setPhoto(photo);
      });
      control.setAttribute("aria-label", hasCover && index === 0 ? "Foto principal" : "Foto adicional " + (hasCover ? index : index + 1));
      control.setAttribute("aria-pressed", String(photo === initial && photos.indexOf(photo) === index));
      control.append(thumb);
      strip.append(control);
    });
  }
  let swatchGroup;
  let colorCaption;
  function clearSelection(group, label) {
    for (const peer of group?.children ?? []) peer.setAttribute("aria-pressed", "false");
    if (label && colorCaption) colorCaption.textContent = label;
  }
  if (row.price_code || variants.length) {
    const summary = element("div", "product-summary");
    if (row.price_code) {
      const priceCode = element("div", "price-code");
      priceCode.append(element("small", "", "Código"), element("strong", "", row.price_code));
      summary.append(priceCode);
    }
    if (variants.length) {
      const picker = element("div", "color-picker");
      const swatches = element("div", "swatches");
      swatchGroup = swatches;
      swatches.setAttribute("role", "group");
      swatches.setAttribute("aria-label", "Cores disponíveis");
      const caption = element("small", "color-caption", hasCover ? "Cores disponíveis" : firstPhoto?.name || "Cores disponíveis");
      colorCaption = caption;
      caption.setAttribute("aria-live", "polite");
      for (const variant of variants) {
        const swatch = button("", "swatch", () => {
          clearSelection(strip);
          clearSelection(swatches);
          swatch.setAttribute("aria-pressed", "true");
          caption.textContent = variant.name;
          setPhoto(variant.photo, variant.name);
        });
        const dot = element("span");
        dot.style.backgroundColor = variant.hex;
        swatch.setAttribute("aria-label", variant.name);
        swatch.setAttribute("aria-pressed", String(!hasCover && variant === firstPhoto));
        swatch.title = variant.name;
        swatch.append(dot);
        swatches.append(swatch);
      }
      picker.append(swatches, caption);
      summary.append(picker);
    }
    body.append(summary);
  }
  const details = element("dl", "product-details");
  for (const [label, value] of [["Fabricante", row.factory], ["Modelo / catálogo", row.model], ["Tipo de móvel", row.category], ["Medidas", row.size], ["Outras informações", row.notes]]) {
    if (!value) continue;
    const detail = element("div", "detail");
    detail.append(element("dt", "", label), element("dd", "", value));
    details.append(detail);
  }
  if (details.children.length) body.append(details);
  card.append(visual);
  if (gallery.length) card.append(strip);
  card.append(body);
  app.replaceChildren(card);
}

async function render() {
  const version = ++renderVersion;
  delete document.body.dataset.print;
  const exampleView = demo && params.has("exemplo");
  const publicView = exampleView || params.has("ficha");
  navigation.hidden = publicView || !signedIn();
  signOutButton.hidden = demo || navigation.hidden;
  try {
    if (exampleView) {
      showFurniture("", params.get("exemplo") === "mesa" ? exampleTable : exampleFurniture);
      app.append(link("Voltar ao painel", "button secondary back-link", "./"));
      return;
    }
    if (publicView) {
      const code = params.get("ficha");
      const slot = Number(/^MIL-(\d{3})$/.exec(code)?.[1]);
      if (!slots.includes(slot)) throw new Error("Esta etiqueta não é válida.");
      const row = await getFurniture(slot);
      if (version === renderVersion) showFurniture(code, row);
      return;
    }
    if (!signedIn()) {
      showLogin();
      return;
    }
    const labelsView = params.has("etiquetas");
    for (const item of navigation.querySelectorAll("a")) {
      if ((item.dataset.nav === "labels") === labelsView) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    }
    if (labelsView) {
      showLabels();
      return;
    }
    const catalog = await listFurniture();
    if (version === renderVersion) {
      rows = catalog;
      showCatalog();
    }
  } catch (error) {
    if (version !== renderVersion) return;
    if (!publicView && !signedIn()) {
      void render();
      return;
    }
    const card = element("section", "public-card");
    card.append(element("h1", "", "Ficha indisponível"), element("p", "lede", error.message),
      button("Tentar novamente", "secondary", render));
    app.replaceChildren(card);
  }
}

signOutButton.addEventListener("click", () => {
  signOut();
  void render();
});
window.addEventListener("storage", (event) => {
  if (demo && event.key === storeKey && !editor.open) void render();
});
void render();
