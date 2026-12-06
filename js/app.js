document.addEventListener("DOMContentLoaded", () => {
  initMap();
  initArtifactForm();
  initAppealGenerator();
});

let map;
let markersLayer;
let activeFilter = "all";

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toast.classList.remove("show");
  }, 3500);
}

function createPinIcon(status) {
  return L.divIcon({
    className: "",
    html: `<div class="custom-pin pin-${status}"></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
    popupAnchor: [0, -10]
  });
}

function buildYandexPanoramaUrl(lat, lng) {
  // Открывает Яндекс.Карты с меткой дома и включённым слоем панорам
  return `https://yandex.ru/maps/?ll=${lng}%2C${lat}&z=17&l=map%2Cstv&pt=${lng}%2C${lat}%2Cpm2rdm`;
}

function initMap() {
  map = L.map("map", {
    center: [59.937, 30.335],
    zoom: 13,
    attributionControl: false
  });

  L.tileLayer("https://tile{s}.maps.2gis.com/tiles?x={x}&y={y}&z={z}", {
    subdomains: ["0", "1", "2", "3"],
    attribution: "&copy; 2GIS",
    maxZoom: 18
  }).addTo(map);

  markersLayer = L.layerGroup().addTo(map);

  updateFilterCounts();
  renderMarkers("all");

  document.querySelectorAll(".filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeFilter = btn.dataset.filter;
      renderMarkers(activeFilter);
    });
  });
}

function updateFilterCounts() {
  document.getElementById("count-all").textContent = BUILDINGS.length;
  document.getElementById("count-red").textContent = BUILDINGS.filter((b) => b.status === "red").length;
  document.getElementById("count-yellow").textContent = BUILDINGS.filter((b) => b.status === "yellow").length;
  document.getElementById("count-green").textContent = BUILDINGS.filter((b) => b.status === "green").length;
}

function renderMarkers(filter) {
  markersLayer.clearLayers();

  const filtered = filter === "all"
    ? BUILDINGS
    : BUILDINGS.filter((b) => b.status === filter);

  filtered.forEach((building) => {
    const marker = L.marker([building.lat, building.lng], {
      icon: createPinIcon(building.status)
    });

    const yandexUrl = buildYandexPanoramaUrl(building.lat, building.lng);
    const popupHtml = `
      <div class="popup-card">
        <span class="popup-badge badge-${building.status}">${building.statusLabel}</span>
        <div class="popup-address">${building.address}</div>
        <div class="popup-type">${building.type}</div>
        <p class="popup-desc">${building.description}</p>
        <div class="popup-actions">
          <a class="popup-link" href="${yandexUrl}" target="_blank" rel="noopener noreferrer">
            Смотреть панораму на Яндекс.Картах
          </a>
          <button type="button" class="popup-appeal-btn" data-building-id="${building.id}">
            Создать обращение по этому дому
          </button>
        </div>
      </div>
    `;

    marker.bindPopup(popupHtml);
    marker.on("popupopen", (e) => {
      const btn = e.popup.getElement().querySelector(".popup-appeal-btn");
      if (btn) {
        btn.addEventListener("click", () => {
          fillAppealFromBuilding(building);
          map.closePopup();
          document.getElementById("appeal-section").scrollIntoView({ behavior: "smooth" });
        });
      }
    });

    marker.addTo(markersLayer);
  });
}

function initArtifactForm() {
  const form = document.getElementById("artifact-form");
  const photoInput = document.getElementById("artifact-photos");
  const uploadHint = document.getElementById("upload-hint");
  const preview = document.getElementById("photo-preview");

  photoInput.addEventListener("change", () => {
    preview.innerHTML = "";
    const files = Array.from(photoInput.files || []);
    if (!files.length) {
      uploadHint.textContent = "Нажмите, чтобы выбрать файлы (JPG, PNG)";
      return;
    }

    uploadHint.textContent = `Выбрано файлов: ${files.length}${files.length < 2 ? " (желательно от 2)" : ""}`;
    files.slice(0, 4).forEach((file) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = document.createElement("img");
        img.src = ev.target.result;
        img.alt = file.name;
        preview.appendChild(img);
      };
      reader.readAsDataURL(file);
    });
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const address = document.getElementById("artifact-address").value.trim();
    const type = document.getElementById("artifact-type").value;

    if (!address) {
      showToast("Укажите адрес дома, чтобы продолжить");
      return;
    }
    if (!type) {
      showToast("Выберите тип исторического объекта");
      return;
    }

    showToast(`Спасибо! Артефакт (${address}) принят в демо-режиме на проверку модераторам`);
    form.reset();
    preview.innerHTML = "";
    uploadHint.textContent = "Нажмите, чтобы выбрать файлы (JPG, PNG)";
  });
}

function initAppealGenerator() {
  const houseSelect = document.getElementById("appeal-house-select");
  const addressInput = document.getElementById("appeal-address");
  const typeSelect = document.getElementById("appeal-type");
  const recipientSelect = document.getElementById("appeal-recipient");
  const nameInput = document.getElementById("appeal-name");
  const emailInput = document.getElementById("appeal-email");
  const appealForm = document.getElementById("appeal-form");
  const copyBtn = document.getElementById("copy-appeal-btn");
  const downloadBtn = document.getElementById("download-appeal-btn");

  BUILDINGS.forEach((b) => {
    const opt = document.createElement("option");
    opt.value = b.id;
    opt.textContent = `${b.address} — ${b.type} (${b.statusLabel})`;
    houseSelect.appendChild(opt);
  });

  houseSelect.addEventListener("change", () => {
    const selected = BUILDINGS.find((b) => String(b.id) === houseSelect.value);
    if (selected) {
      fillAppealFromBuilding(selected);
    }
  });

  [addressInput, typeSelect, recipientSelect, nameInput, emailInput].forEach((el) => {
    el.addEventListener("input", updateAppealPreview);
    el.addEventListener("change", updateAppealPreview);
  });

  copyBtn.addEventListener("click", async () => {
    const text = document.getElementById("appeal-preview").textContent;
    try {
      await navigator.clipboard.writeText(text);
      showToast("Текст обращения скопирован в буфер обмена");
    } catch {
      showToast("Не удалось скопировать автоматически — выделите текст вручную");
    }
  });

  downloadBtn.addEventListener("click", () => {
    const text = document.getElementById("appeal-preview").textContent;
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "obraschenie-kod-paradnoy.txt";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast("Файл обращения (.txt) сохранён");
  });

  appealForm.addEventListener("submit", (e) => {
    e.preventDefault();
    showToast("Демо-режим: в рабочей версии обращение направляется в электронную приёмную");
  });

  updateAppealPreview();
}

function fillAppealFromBuilding(building) {
  document.getElementById("appeal-house-select").value = String(building.id);
  document.getElementById("appeal-address").value = building.address;
  document.getElementById("appeal-type").value = building.type;
  updateAppealPreview();
}

function updateAppealPreview() {
  const address = document.getElementById("appeal-address").value.trim() || "[укажите адрес]";
  const type = document.getElementById("appeal-type").value;
  const recipientSelect = document.getElementById("appeal-recipient");
  const recipientText = recipientSelect.options[recipientSelect.selectedIndex].text;
  const name = document.getElementById("appeal-name").value.trim() || "[ФИО заявителя]";
  const email = document.getElementById("appeal-email").value.trim() || "[e-mail для ответа]";
  const today = new Date().toLocaleDateString("ru-RU");

  const text = `Кому: ${recipientText}
От: ${name}
Контактный e-mail: ${email}
Дата: ${today}

ЗАЯВЛЕНИЕ
о сохранении ценного исторического элемента при проведении ремонтных работ

В многоквартирном доме исторической застройки по адресу: Санкт-Петербург, ${address} зафиксирован подлинный исторический элемент общего имущества — «${type}», представляющий художественную и историко-культурную ценность для облика квартала.

В целях сохранения исторической среды Санкт-Петербурга, а также руководствуясь Правилами благоустройства территории Санкт-Петербурга и рекомендациями по бережному ремонту объектов рядовой исторической застройки, прошу:

1. Учесть наличие указанного исторического элемента («${type}») при планировании и выполнении текущего и капитального ремонта дома по адресу: Санкт-Петербург, ${address}.
2. Не допускать демонтаж и замену подлинного элемента на типовые современные конструкции (ПВХ, металлические двери и др.), предусмотрев его сохранение либо бережный ремонт.
3. Сообщить о принятых мерах и плановых сроках работ по указанному адресу в установленный законом срок на электронную почту: ${email}.

Приложение: фотофиксация элемента (реестр гражданской инициативы «Код парадной»).

С уважением,
${name}`;

  document.getElementById("appeal-preview").textContent = text;
}
