console.log("file.js loaded");

const DB_NAME = "AashviFileManagerDB";
const RECORD_STORE = "records";
const ADMIN_STORE = "admins";
const TITLE_CONFIG_STORE = "titleConfigs";
const CATEGORIES = [
  "BND CRM (Cations & Anions, TDS)",
  "BND CRM (pH, Conductivity, solids)",
  "AQCRM CRM (Cations & Anions, TDS)",
  "AQCRM CRM (turbidity, colour)",
  "RM (Oils)",
  "RM (turmeric powder)",
  "OTHER"
];
const DEFAULT_TITLES = {
  "BND CRM (Cations & Anions, TDS)": Array(26).fill().map((_, i) => ({ title: `BND_Doc_${i + 1}`, requiredSignatures: 1 })),
  "BND CRM (pH, Conductivity, solids)": Array(23).fill().map((_, i) => ({ title: `BND_Doc_${i + 1}`, requiredSignatures: 1 })),
  "AQCRM CRM (Cations & Anions, TDS)": Array(25).fill().map((_, i) => ({ title: `AQCRM_Doc_${i + 1}`, requiredSignatures: 1 })),
  "AQCRM CRM (turbidity, colour)": Array(22).fill().map((_, i) => ({ title: `AQCRM_Doc_${i + 1}`, requiredSignatures: 1 })),
  "RM (Oils)": Array(19).fill().map((_, i) => ({ title: `RM_Doc_${i + 1}`, requiredSignatures: 1 })),
  "RM (turmeric powder)": Array(19).fill().map((_, i) => ({ title: `RM_Doc_${i + 1}`, requiredSignatures: 1 })),
  "OTHER": Array(26).fill().map((_, i) => ({ title: `Doc_${i + 1}`, requiredSignatures: 1 }))
};
const ATTACHMENT_COUNTS = {
  "BND CRM (Cations & Anions, TDS)": 26,
  "BND CRM (pH, Conductivity, solids)": 23,
  "AQCRM CRM (Cations & Anions, TDS)": 25,
  "AQCRM CRM (turbidity, colour)": 22,
  "RM (Oils)": 19,
  "RM (turmeric powder)": 19,
  "OTHER": 26
};
let db;
let isAdmin = false;
let isMasterAdmin = false;
let currentUser = null;
let admins = [];
let titleConfigs = {};
let collapsedRecords = {};

async function loadTitleConfigs() {
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(TITLE_CONFIG_STORE, "readonly");
      const store = tx.objectStore(TITLE_CONFIG_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        titleConfigs = req.result.reduce((acc, config) => ({ ...acc, [config.category]: config.configs }), {});
        console.log("Title configs loaded:", titleConfigs);
        resolve();
      };
      req.onerror = (e) => {
        console.error("Failed to load title configs:", e.target.error);
        reject(`Failed to load title configs: ${e.target.error.message}`);
      };
    } catch (error) {
      console.error("Exception in loadTitleConfigs:", error);
      reject(`Exception in loadTitleConfigs: ${error.message}`);
    }
  });
}

async function saveTitleConfig(category, configs) {
  return new Promise((resolve, reject) => {
    try {
      console.log(`Attempting to save configs for category ${category}:`, configs);
      const tx = db.transaction(TITLE_CONFIG_STORE, "readwrite");
      const store = tx.objectStore(TITLE_CONFIG_STORE);
      const req = store.put({ category, configs });
      req.onsuccess = () => {
        console.log(`Configs saved successfully for category ${category}`);
        titleConfigs[category] = configs;
        resolve();
      };
      req.onerror = (e) => {
        console.error(`Failed to save configs for category ${category}:`, e.target.error);
        reject(`Failed to save configs: ${e.target.error.message}`);
      };
    } catch (error) {
      console.error(`Exception in saveTitleConfig for ${category}:`, error);
      reject(`Exception in saveTitleConfig: ${error.message}`);
    }
  });
}

async function ensureDefaultAdmin() {
  try {
    const admins = await getAdmins();
    if (admins.length === 0) {
      console.log("No admins found, creating default admin and master admin");
      const defaultAdmin = {
        username: "admin1",
        password: "admin123",
        masterAdmin: false,
        createdAt: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
      };
      const masterAdmin = {
        username: "master",
        password: "master123",
        masterAdmin: true,
        createdAt: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
      };
      await addAdmin(defaultAdmin);
      await addAdmin(masterAdmin);
      console.log("Default admin and master admin created: admin1, master");
      alert("Default admin created:\nUsername: admin1\nPassword: admin123\nMaster Admin created:\nUsername: master\nPassword: master123");
    } else {
      console.log(`Admins already exist: ${admins.length}`);
    }
  } catch (error) {
    console.error("Failed to ensure default admin:", error);
    alert(`Error ensuring default admin: ${error}. Please check the console and try again.`);
  }
}

function openDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      console.error("IndexedDB not supported in this browser");
      alert("This browser does not support IndexedDB. Please use a modern browser.");
      reject("IndexedDB not supported");
      return;
    }
    const req = indexedDB.open(DB_NAME, 17);
    req.onerror = (e) => {
      console.error("DB open failed:", e.target.error);
      alert(`Failed to open database: ${e.target.error.message}. Please try again.`);
      reject(`DB open failed: ${e.target.error.message}`);
    };
    req.onsuccess = () => {
      db = req.result;
      console.log("Database opened successfully, version:", db.version);
      loadTitleConfigs()
        .then(() => {
          ensureDefaultAdmin()
            .then(() => resolve())
            .catch((error) => {
              console.error("Failed to ensure default admin in openDB:", error);
              reject(error);
            });
        })
        .catch((error) => {
          console.error("Failed to load title configs in openDB:", error);
          alert(`Failed to initialize database: ${error}`);
          reject(error);
        });
    };
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      console.log("Upgrading database from version", e.oldVersion, "to", e.newVersion);
      try {
        if (!db.objectStoreNames.contains(RECORD_STORE)) {
          db.createObjectStore(RECORD_STORE, { keyPath: "id", autoIncrement: true });
        }
        if (!db.objectStoreNames.contains(ADMIN_STORE)) {
          db.createObjectStore(ADMIN_STORE, { keyPath: "username" });
        }
        if (!db.objectStoreNames.contains(TITLE_CONFIG_STORE)) {
          const titleStore = db.createObjectStore(TITLE_CONFIG_STORE, { keyPath: "category" });
          Object.entries(DEFAULT_TITLES).forEach(([category, configs]) => {
            titleStore.add({ category, configs });
          });
        }
        if (e.oldVersion < 17) {
          const tx = e.target.transaction;
          const store = tx.objectStore(RECORD_STORE);
          store.openCursor().onsuccess = (event) => {
            const cursor = event.target.result;
            if (cursor) {
              const record = cursor.value;
              if (record.attachments) {
                record.attachments.forEach((att) => {
                  att.requiredAdminsByLevel = Array.isArray(att.requiredAdminsByLevel) ? att.requiredAdminsByLevel : Array(att.requiredSignatures || 1).fill().map(() => []);
                  if (!att.files || !Array.isArray(att.files)) att.files = [];
                  if (!att.observation) att.observation = "";
                  if (!att.observationBy) att.observationBy = "";
                  if (!att.signatures || !Array.isArray(att.signatures)) att.signatures = [];
                });
                delete record.signatures;
                if (!record.observation) record.observation = "";
                cursor.update(record);
              }
              cursor.continue();
            }
          };
          const adminStore = tx.objectStore(ADMIN_STORE);
          adminStore.openCursor().onsuccess = (event) => {
            const cursor = event.target.result;
            if (cursor) {
              const admin = cursor.value;
              delete admin.levels;
              delete admin.hierarchyLevel;
              if (admin.username === "master") {
                admin.masterAdmin = true;
              } else {
                admin.masterAdmin = false;
              }
              cursor.update(admin);
              cursor.continue();
            }
          };
        }
        console.log("Database upgraded or created, version:", db.version);
      } catch (error) {
        console.error("Error during onupgradeneeded:", error);
        reject(`Schema upgrade failed: ${error.message}`);
      }
    };
  });
}

document.addEventListener("keydown", (e) => {
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "m") {
    console.log("Ctrl+Shift+M pressed, opening master admin login modal");
    showMasterAdminLoginModal();
  }
});

function showMasterAdminLoginModal() {
  console.log("Opening master admin login modal");
  if (!db) {
    console.error("Database not initialized");
    alert("Database not initialized. Please refresh the page and try again.");
    return;
  }
  const modal = document.createElement("div");
  modal.id = "masterAdminLoginModal";
  modal.className = "modal-form";
  modal.style = "max-width: 400px; padding: 15px; margin: 10px auto; position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); background: white; border-radius: 8px; box-shadow: 0 4px 8px rgba(0,0,0,0.2);";
  modal.innerHTML = `
    <h3 style="font-size: 18px; margin-bottom: 10px;">Master Admin Login</h3>
    <form id="masterAdminLoginForm">
      <label for="masterUsername" style="font-size: 14px;">Username:</label>
      <input type="text" id="masterUsername" required style="width: 100%; padding: 4px; font-size: 14px; margin-bottom: 10px;" /><br/>
      <label for="masterPassword" style="font-size: 14px;">Password:</label>
      <input type="password" id="masterPassword" required style="width: 100%; padding: 4px; font-size: 14px; margin-bottom: 10px;" /><br/>
      <button type="submit" style="background-color: #28a745; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer;">Login</button>
      <button type="button" onclick="document.getElementById('masterAdminLoginModal').remove();" style="background-color: #dc3545; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer; margin-left: 10px;">Cancel</button>
    </form>
  `;
  document.body.appendChild(modal);

  const form = document.getElementById("masterAdminLoginForm");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = document.getElementById("masterUsername").value.trim();
    const password = document.getElementById("masterPassword").value;
    console.log(`Master admin login attempt: username=${username}`);
    try {
      const tx = db.transaction(ADMIN_STORE, "readonly");
      const store = tx.objectStore(ADMIN_STORE);
      const req = store.get(username);
      req.onsuccess = () => {
        const admin = req.result;
        console.log("Admin retrieved:", admin);
        if (admin && admin.password === password && admin.masterAdmin) {
          currentUser = username;
          isAdmin = true;
          isMasterAdmin = true;
          console.log(`Master admin login successful: ${username}`);
          alert("Master admin login successful!");
          modal.remove();
          renderTable(false);
        } else {
          console.error("Master admin login failed: Invalid credentials or not a master admin", { adminExists: !!admin, passwordMatch: admin?.password === password, isMasterAdmin: admin?.masterAdmin });
          alert("Invalid username, password, or not a master admin.");
        }
      };
      req.onerror = (e) => {
        console.error("Failed to verify master admin:", e.target.error);
        alert("Failed to verify credentials. Please try again.");
      };
    } catch (error) {
      console.error("Exception in master admin login:", error);
      alert("Error during login: " + error.message);
    }
  });
}

async function fixMasterAdmin() {
  try {
    if (!db) {
      throw new Error("Database not initialized");
    }
    const tx = db.transaction(ADMIN_STORE, "readwrite");
    const store = tx.objectStore(ADMIN_STORE);
    const req = store.get("master");
    req.onsuccess = async () => {
      const admin = req.result;
      if (!admin || !admin.masterAdmin || admin.password !== "master123") {
        const masterAdmin = {
          username: "master",
          password: "master123",
          masterAdmin: true,
          createdAt: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
        };
        await store.put(masterAdmin);
        console.log("Master admin created or updated");
      } else {
        console.log("Master admin already exists and is valid");
      }
    };
    req.onerror = (e) => {
      console.error("Failed to check master admin:", e.target.error);
      throw new Error(`Failed to check master admin: ${e.target.error.message}`);
    };
  } catch (error) {
    console.error("Exception in fixMasterAdmin:", error);
    alert(`Failed to fix master admin: ${error.message}`);
  }
}

async function getAdmins() {
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(ADMIN_STORE, "readonly");
      const store = tx.objectStore(ADMIN_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        admins = req.result.map(admin => ({ username: admin.username, masterAdmin: admin.masterAdmin || false }));
        console.log("Admins fetched:", admins);
        resolve(admins);
      };
      req.onerror = (e) => {
        console.error("Failed to fetch admins:", e.target.error);
        reject(`Failed to fetch admins: ${e.target.error.message}`);
      };
    } catch (error) {
      console.error("Exception in getAdmins:", error);
      reject(`Exception in getAdmins: ${error.message}`);
    }
  });
}

async function addAdmin(admin) {
  return new Promise((resolve, reject) => {
    if (!admin || !admin.username || !admin.password) {
      const msg = "Username or password missing";
      console.error("addAdmin failed:", msg);
      reject(msg);
      return;
    }
    try {
      const tx = db.transaction(ADMIN_STORE, "readwrite");
      const store = tx.objectStore(ADMIN_STORE);
      const req = store.add(admin);
      req.onsuccess = () => {
        console.log(`Admin ${admin.username} added successfully`);
        resolve();
      };
      req.onerror = (e) => {
        const errMsg = e.target?.error?.message || "Unknown error";
        console.error(`Failed to add admin ${admin.username}:`, errMsg);
        const userMsg = errMsg.includes("Key already exists")
          ? `Username ${admin.username} already exists.`
          : `Failed to add admin: ${errMsg}`;
        alert(userMsg);
        reject(userMsg);
      };
    } catch (error) {
      console.error("Exception in addAdmin:", error);
      reject(`Exception in addAdmin: ${error.message}`);
    }
  });
}
window.addEventListener("DOMContentLoaded", async () => {
  try {
    await openDB();
    await getAdmins();
    await fixMasterAdmin();
    await renderTable(false); // Initialize table rendering on page load
  } catch (error) {
    console.error("Initialization failed:", error);
    alert(`Failed to initialize application: ${error.message || error}. Please try again.`);
  }
});

async function deleteAdmin(username) {
  return new Promise((resolve, reject) => {
    if (!username) {
      const msg = "Username is required to delete admin";
      console.error(msg);
      reject(msg);
      return;
    }
    try {
      const tx = db.transaction(ADMIN_STORE, "readwrite");
      const store = tx.objectStore(ADMIN_STORE);
      const req = store.delete(username);
      req.onsuccess = () => {
        console.log(`Admin ${username} deleted successfully`);
        resolve();
      };
      req.onerror = (e) => {
        console.error(`Failed to delete admin ${username}:`, e.target.error);
        alert("Failed to delete admin. Please try again.");
        reject(`Delete failed: ${e.target.error.message}`);
      };
    } catch (error) {
      console.error("Exception in deleteAdmin:", error);
      reject(`Exception in deleteAdmin: ${error.message}`);
    }
  });
}

async function getRecords() {
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(RECORD_STORE, "readonly");
      const store = tx.objectStore(RECORD_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        console.log("Records fetched:", req.result.length);
        resolve(req.result);
      };
      req.onerror = (e) => {
        console.error("Read failed:", e.target.error);
        alert("Failed to read records. Please try again.");
        reject(`Read failed: ${e.target.error.message}`);
      };
    } catch (error) {
      console.error("Exception in getRecords:", error);
      reject(`Exception in getRecords: ${error.message}`);
    }
  });
}

async function saveRecord(record) {
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(RECORD_STORE, "readwrite");
      const store = tx.objectStore(RECORD_STORE);
      const req = store.add(record);
      req.onsuccess = () => {
        console.log("Record saved successfully:", record);
        resolve();
      };
      req.onerror = (e) => {
        console.error("Write failed:", e.target.error);
        alert("Failed to save record. Please try again. Check Console for details.");
        reject(`Write failed: ${e.target.error.message}`);
      };
    } catch (error) {
      console.error("Exception in saveRecord:", error);
      reject(`Exception in saveRecord: ${error.message}`);
    }
  });
}

async function updateRecord(id, updatedRecord) {
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(RECORD_STORE, "readwrite");
      const store = tx.objectStore(RECORD_STORE);
      updatedRecord.id = id;
      const req = store.put(updatedRecord);
      req.onsuccess = () => {
        console.log(`Record ${id} updated successfully`);
        resolve();
      };
      req.onerror = (e) => {
        console.error("Update failed:", e.target.error);
        alert("Failed to update record. Please try again.");
        reject(`Update failed: ${e.target.error.message}`);
      };
    } catch (error) {
      console.error("Exception in updateRecord:", error);
      reject(`Exception in updateRecord: ${error.message}`);
    }
  });
}

async function deleteRecord(id) {
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(RECORD_STORE, "readwrite");
      const store = tx.objectStore(RECORD_STORE);
      const req = store.delete(id);
      req.onsuccess = () => {
        console.log(`Record ${id} deleted successfully`);
        resolve();
      };
      req.onerror = (e) => {
        console.error("Delete failed:", e.target.error);
        alert("Failed to delete record. Please try again.");
        reject(`Delete failed: ${e.target.error.message}`);
      };
    } catch (error) {
      console.error("Exception in deleteRecord:", error);
      reject(`Exception in deleteRecord: ${error.message}`);
    }
  });
}

async function toAttachments(fileList, category, index) {
  if (!fileList || fileList.length === 0) {
    console.log("toAttachments: No files provided, returning empty array");
    return [];
  }
  const configs = titleConfigs[category] || DEFAULT_TITLES[category] || [];
  const defaultRequiredSignatures = configs[index % configs.length]?.requiredSignatures || 1;
  try {
    const attachments = await Promise.all([...fileList].map((f, i) =>
      new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => {
          const defaultTitle = configs[(index + i) % configs.length]?.title || f.name;
          console.log(`toAttachments: Processing file ${f.name}, default title: ${defaultTitle}, default requiredSignatures: ${defaultRequiredSignatures}`);
          showSignatureRequirementModal(defaultRequiredSignatures, Array(defaultRequiredSignatures).fill().map(() => []), defaultTitle, (requiredSignatures, requiredAdminsByLevel, selectedFileName) => {
            if (requiredSignatures === null || requiredAdminsByLevel === null || selectedFileName === null) {
              console.log(`toAttachments: Cancelled for file ${f.name}`);
              resolve(null); // Skip this attachment
              return;
            }
            for (let j = 0; j < requiredSignatures; j++) {
              if (!requiredAdminsByLevel[j] || requiredAdminsByLevel[j].length === 0) {
                console.log(`toAttachments: Invalid admin selection for Level ${j + 1} in file ${f.name}`);
                resolve(null);
                return;
              }
            }
            const attachment = {
              fileName: selectedFileName,
              originalFileName: f.name,
              dataURL: fr.result,
              addedAt: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
              status: "Pending",
              requiredSignatures: requiredSignatures,
              requiredAdminsByLevel: requiredAdminsByLevel,
              observation: "",
              observationBy: "",
              signatures: [],
              files: [{ fileName: selectedFileName, originalFileName: f.name, dataURL: fr.result }]
            };
            console.log(`toAttachments: Created attachment for ${f.name}:`, attachment);
            resolve(attachment);
          });
        };
        fr.onerror = (e) => {
          console.error("FileReader error for", f.name, e);
          reject(`Failed to read file ${f.name}`);
        };
        fr.readAsDataURL(f);
      })
    ));
    const validAttachments = attachments.filter(att => att !== null);
    console.log(`toAttachments: Created ${validAttachments.length} attachments, all set to Pending`);
    return validAttachments;
  } catch (error) {
    console.error("toAttachments failed:", error);
    return [];
  }
}

async function toSignature(file, level) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => {
      console.log(`toSignature: Processing file for level ${level + 1}, dataURL: ${fr.result.slice(0, 50)}...`);
      if (typeof fr.result !== 'string' || !fr.result.startsWith('data:')) {
        console.error(`Invalid data URL for signature file`);
        reject(`Invalid data URL for signature file`);
        return;
      }
      const signature = {
        username: currentUser,
        level: level,
        dataURL: fr.result,
        signedAt: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
      };
      resolve(signature);
    };
    fr.onerror = (e) => {
      console.error("FileReader error for signature:", e);
      reject(`Failed to read signature file: ${e}`);
    };
    fr.readAsDataURL(file);
  });
}

function createEmptyAttachment(index, category) {
  const emptyDataURL = "data:text/plain;base64,AA==";
  const configs = titleConfigs[category] || DEFAULT_TITLES[category] || [];
  const fileName = configs[index % configs.length]?.title || `Doc_${index + 1}`;
  const requiredSignatures = configs[index % configs.length]?.requiredSignatures || 1;
  console.log(`createEmptyAttachment: Creating empty attachment for category ${category}, index ${index}, fileName: ${fileName}, requiredSignatures: ${requiredSignatures}`);
  return {
    fileName,
    files: [],
    dataURL: emptyDataURL,
    addedAt: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
    status: "Pending",
    requiredSignatures,
    requiredAdminsByLevel: Array(requiredSignatures).fill().map(() => []),
    observation: "",
    observationBy: "",
    signatures: []
  };
}

function showTitleEditModal() {
  console.log("Opening title edit modal");
  const modal = document.createElement("div");
  modal.id = "titleEditModal";
  modal.className = "modal-form";
  modal.style = "max-width: 400px; padding: 15px; margin: 10px";
  modal.innerHTML = `
    <h3 style="font-size: 18px; margin-bottom: 10px;">Edit Titles</h3>
    <label for="categorySelect" style="font-size: 14px;">Select Category:</label>
    <select id="categorySelect" required style="width: 100%; padding: 4px; font-size: 14px; margin-bottom: 10px;">
      <option value="" disabled selected>Select a category</option>
      ${CATEGORIES.map(cat => `<option value="${cat}">${cat}</option>`).join("")}
    </select>
    <div id="titleEditScroll" style="max-height: 300px; overflow-y: auto; margin-bottom: 10px;">
      <form id="titleEditForm"></form>
    </div>
    <button type="button" onclick="document.getElementById('titleEditModal').remove();" style="background-color: #dc3545; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer;">Cancel</button>
  `;
  document.body.appendChild(modal);

  const categorySelect = document.getElementById("categorySelect");
  const titleEditForm = document.getElementById("titleEditForm");

  categorySelect.addEventListener("change", () => {
    const category = categorySelect.value;
    if (!category) {
      titleEditForm.innerHTML = "";
      return;
    }
    const titleCount = ATTACHMENT_COUNTS[category] || 0;
    const currentConfigs = titleConfigs[category] || DEFAULT_TITLES[category] || [];
    console.log(`Category selected: ${category}, title count: ${titleCount}, current configs:`, currentConfigs);

    titleEditForm.innerHTML = `
      ${Array.from({ length: titleCount }, (_, i) => `
        <div style="margin-bottom: 8px;">
          <label for="title_${i}" style="font-size: 14px;">Title ${i + 1}:</label>
          <input type="text" id="title_${i}" value="${currentConfigs[i]?.title || `Doc_${i + 1}`}" required style="width: 100%; padding: 4px; font-size: 14px;"><br/>
          <label for="sig_${i}" style="font-size: 14px;">Required Signatures:</label>
          <select id="sig_${i}" required style="width: 100%; padding: 4px; font-size: 14px;">
            <option value="1" ${currentConfigs[i]?.requiredSignatures === 1 ? "selected" : ""}>1</option>
            <option value="2" ${currentConfigs[i]?.requiredSignatures === 2 ? "selected" : ""}>2</option>
            <option value="3" ${currentConfigs[i]?.requiredSignatures === 3 ? "selected" : ""}>3</option>
          </select>
        </div>
      `).join("")}
      <button type="submit" style="background-color: #28a745; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer;">Save</button>
    `;

    titleEditForm.onsubmit = async (e) => {
      e.preventDefault();
      const newConfigs = Array.from({ length: titleCount }, (_, i) => {
        const titleInput = document.getElementById(`title_${i}`);
        const sigInput = document.getElementById(`sig_${i}`);
        return {
          title: titleInput ? titleInput.value.trim() || currentConfigs[i]?.title || `Doc_${i + 1}` : currentConfigs[i]?.title || `Doc_${i + 1}`,
          requiredSignatures: sigInput ? parseInt(sigInput.value) : currentConfigs[i]?.requiredSignatures || 1
        };
      });
      console.log(`Submitting new configs for ${category}:`, newConfigs);

      try {
        await saveTitleConfig(category, newConfigs);
        await loadTitleConfigs();
        await renderTable(false);
        modal.remove();
        alert(`Titles and signature requirements for ${category} updated successfully!`);
        console.log(`Configs updated and table refreshed for ${category}`);
      } catch (error) {
        console.error("Failed to save configs:", error);
        alert(`Failed to update configs: ${error}. Please try again. Check Console for details.`);
      }
    };
  });
}

function showSignatureRequirementModal(signatureCount, requiredAdminsByLevel, defaultFileName = '', callback) {
  console.log(`showSignatureRequirementModal: Opening modal for ${signatureCount || "unspecified"} signatures, preselected admins by level:`, requiredAdminsByLevel, `defaultFileName: ${defaultFileName}`);
  if (admins.length === 0) {
    alert("No admins available. Please create admins in the Admin Management section.");
    console.log("Modal blocked: no admins available");
    callback(null, null, null);
    return;
  }

  const modal = document.createElement("div");
  modal.id = "signatureRequirementModal";
  modal.className = "modal-form";
  modal.style = "max-width: 400px; padding: 15px;";
  let currentLevel = 0;

  const collectedAdminsByLevel = requiredAdminsByLevel && requiredAdminsByLevel.length === signatureCount
    ? [...requiredAdminsByLevel]
    : Array(signatureCount).fill().map(() => []);

  let selectedFileName = defaultFileName;

  const updateModalContent = () => {
    modal.innerHTML = `
      <h3 style="font-size: 18px; margin-bottom: 10px;">Configure Signature Requirements - Level ${currentLevel + 1}</h3>
      <form id="signatureRequirementForm">
        ${currentLevel === 0 ? `
          <label for="fileNameInput" style="font-size: 14px;">File Name:</label>
          <input type="text" id="fileNameInput" value="${selectedFileName}" required style="width: 100%; padding: 4px; font-size: 14px; margin-bottom: 10px;" placeholder="Enter file name"><br/>
          <label for="signatureCount" style="font-size: 14px;">Signatures Required:</label>
          <select id="signatureCount" required style="width: 100%; padding: 4px; font-size: 14px; margin-bottom: 10px;">
            <option value="1" ${signatureCount === 1 ? "selected" : ""}>1</option>
            <option value="2" ${signatureCount === 2 ? "selected" : ""}>2</option>
            <option value="3" ${signatureCount === 3 ? "selected" : ""}>3</option>
          </select><br/>
        ` : ""}
        <div id="adminSelection" style="margin-top: 10px;">
          <h4 style="font-size: 16px;">Select Admins for Level ${currentLevel + 1} (At least one required)</h4>
          ${admins.filter(admin => !admin.masterAdmin).map(admin => `
            <input type="checkbox" id="admin_${admin.username}_level${currentLevel}" name="requiredAdmins_level${currentLevel}" value="${admin.username}" ${collectedAdminsByLevel[currentLevel]?.includes(admin.username) ? "checked" : ""} />
            <label for="admin_${admin.username}_level${currentLevel}" style="font-size: 14px;">${admin.username}</label><br/>
          `).join("")}
        </div>
        <button type="button" id="nextLevelBtn" style="background-color: #007bff; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer; margin-top: 10px;">${currentLevel < signatureCount - 1 ? "Next" : "Confirm"}</button>
        <button type="button" id="cancelBtn" style="background-color: #dc3545; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer; margin-left: 10px;">Cancel</button>
        ${currentLevel > 0 ? `<button type="button" id="prevLevelBtn" style="background-color: #6c757d; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer; margin-left: 10px;">Previous</button>` : ""}
      </form>
    `;
    if (!document.body.contains(modal)) {
      document.body.appendChild(modal);
    }

    const form = document.getElementById("signatureRequirementForm");
    const nextBtn = document.getElementById("nextLevelBtn");
    const cancelBtn = document.getElementById("cancelBtn");
    const prevBtn = document.getElementById("prevLevelBtn");

    nextBtn.addEventListener("click", () => {
      if (currentLevel === 0) {
        const fileNameInput = document.getElementById("fileNameInput");
        selectedFileName = fileNameInput ? fileNameInput.value.trim() : defaultFileName;
        if (!selectedFileName) {
          alert("Please enter a valid file name.");
          console.log("Validation failed: No file name entered");
          return;
        }
        const newSignatureCount = parseInt(document.getElementById("signatureCount").value);
        if (newSignatureCount !== signatureCount) {
          while (collectedAdminsByLevel.length < newSignatureCount) {
            collectedAdminsByLevel.push([]);
          }
          collectedAdminsByLevel.length = newSignatureCount;
          signatureCount = newSignatureCount;
        }
      }

      const selectedAdmins = Array.from(document.querySelectorAll(`input[name="requiredAdmins_level${currentLevel}"]:checked`)).map(cb => cb.value);
      if (selectedAdmins.length === 0) {
        alert(`Please select at least one admin for Level ${currentLevel + 1}.`);
        console.log(`Validation failed: No admins selected for Level ${currentLevel + 1}`);
        return;
      }
      collectedAdminsByLevel[currentLevel] = selectedAdmins;
      console.log(`Collected admins for Level ${currentLevel + 1}:`, selectedAdmins);

      if (currentLevel < signatureCount - 1) {
        currentLevel++;
        updateModalContent();
      } else {
        for (let j = 0; j < signatureCount; j++) {
          if (!collectedAdminsByLevel[j] || collectedAdminsByLevel[j].length === 0) {
            alert(`Please select at least one admin for Level ${j + 1}.`);
            console.log(`Validation failed: No admins selected for Level ${j + 1}`);
            return;
          }
        }
        if (signatureCount >= 2) {
          const level1Admins = new Set(collectedAdminsByLevel[0]);
          const level2Admins = new Set(collectedAdminsByLevel[1]);
          if (![...level2Admins].some(admin => !level1Admins.has(admin))) {
            alert("Level 2 must have at least one different admin from Level 1.");
            console.log("Validation failed: Level 2 admins are not distinct from Level 1");
            return;
          }
          if (signatureCount === 3) {
            const level3Admins = new Set(collectedAdminsByLevel[2]);
            if (![...level3Admins].some(admin => !level1Admins.has(admin) && !level2Admins.has(admin))) {
              alert("Level 3 must have at least one different admin from Levels 1 and 2.");
              console.log("Validation failed: Level 3 admins are not distinct from Levels 1 and 2");
              return;
            }
          }
        }
        console.log(`Signature requirements set: ${signatureCount} signatures, Admins by level:`, collectedAdminsByLevel, `File name: ${selectedFileName}`);
        callback(signatureCount, collectedAdminsByLevel, selectedFileName);
        modal.remove();
      }
    });

    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        const selectedAdmins = Array.from(document.querySelectorAll(`input[name="requiredAdmins_level${currentLevel}"]:checked`)).map(cb => cb.value);
        collectedAdminsByLevel[currentLevel] = selectedAdmins;
        currentLevel--;
        updateModalContent();
      });
    }

    cancelBtn.addEventListener("click", () => {
      console.log("Signature requirement modal cancelled");
      modal.remove();
      callback(null, null, null);
    });
  };

  updateModalContent();
}

function showEditSignaturesModal(recordId, attachmentIndex) {
  console.log(`showEditSignaturesModal: Attempting to open modal for record ${recordId}, attachment index ${attachmentIndex}, isMasterAdmin: ${isMasterAdmin}`);
  
  if (!isMasterAdmin) {
    console.error("Access denied: Only master admin can edit signature timestamps");
    alert("Only the master admin can edit signature timestamps.");
    return;
  }

  if (!db) {
    console.error("Database not initialized");
    alert("Database not initialized. Please refresh the page and try again.");
    return;
  }

  // Helper function to validate and parse date strings
  function parseAndValidateDate(dateString) {
    if (!dateString || typeof dateString !== "string") return { isValid: false, date: null };

    // Handle formats like "DD/MM/YYYY, HH:mm:ss" or "DD/M/YYYY, h:mm:ss a"
    const regex = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4}),\s*(\d{1,2}):(\d{2}):(\d{2})\s*(am|pm|AM|PM)?$/i;
    const match = dateString.match(regex);
    if (!match) return { isValid: false, date: null };

    let [_, day, month, year, hours, minutes, seconds, period] = match;
    day = day.padStart(2, "0");
    month = month.padStart(2, "0");
    hours = parseInt(hours);
    if (period) {
      period = period.toLowerCase();
      if (period === "pm" && hours < 12) hours += 12;
      if (period === "am" && hours === 12) hours = 0;
    }
    const isoString = `${year}-${month}-${day}T${hours.toString().padStart(2, "0")}:${minutes}:${seconds}`;
    const date = new Date(isoString);
    const isValid = !isNaN(date.getTime());
    return { isValid, date: isValid ? date : null };
  }

  const tx = db.transaction(RECORD_STORE, "readonly"); // Read-only for fetching record
  const store = tx.objectStore(RECORD_STORE);
  const req = store.get(Number(recordId));
  req.onsuccess = () => {
    const record = req.result;
    if (!record || !record.attachments) {
      console.error(`Record ${recordId} not found or has no attachments`);
      alert("Record not found. Please try again.");
      return;
    }
    const attachment = record.attachments[attachmentIndex];
    if (!attachment) {
      console.error(`Attachment at index ${attachmentIndex} not found in record ${recordId}`);
      alert("Attachment not found. Please try again.");
      return;
    }
    const modal = document.createElement("div");
    modal.id = "editSignaturesModal";
    modal.className = "modal-form";
    modal.style = "max-width: 600px; padding: 15px; margin: 10px auto; position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); background: white; border-radius: 8px; box-shadow: 0 4px 8px rgba(0,0,0,0.2);";
    let signaturesHtml = "<h3>Current Signatures</h3><ul>";
    (attachment.signatures || []).forEach((sig, idx) => {
      const { isValid, date } = parseAndValidateDate(sig.signedAt);
      const signedAtDisplay = isValid ? date.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : "Invalid or not signed";
      const inputValue = isValid ? date.toISOString().slice(0, 16) : "";
      if (!isValid && sig.signedAt) {
        console.warn(`Invalid date found for signature ${idx + 1} by ${sig.username}: ${sig.signedAt}`);
      }
      signaturesHtml += `
        <li>
          ${sig.username}: ${signedAtDisplay}
          <input type="datetime-local" id="sigTime_${idx}" value="${inputValue}" style="padding: 4px; margin-left: 10px;" />
          <button onclick="document.getElementById('sigTime_${idx}').value='';" style="background-color: #dc3545; color: white; border: none; padding: 2px 6px; border-radius: 4px; cursor: pointer; margin-left: 5px;">Clear</button>
        </li>`;
    });
    signaturesHtml += "</ul>";
    modal.innerHTML = `
      <h3 style="font-size: 18px; margin-bottom: 10px;">Edit Signature Timestamps for ${attachment.fileName}</h3>
      ${signaturesHtml}
      <form id="editSignaturesForm">
        <button type="submit" style="background-color: #28a745; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer;">Save Timestamps</button>
        <button type="button" onclick="document.getElementById('editSignaturesModal').remove();" style="background-color: #dc3545; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer; margin-left: 10px;">Close</button>
      </form>
    `;
    document.body.appendChild(modal);

    const form = document.getElementById("editSignaturesForm");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        // Create a new transaction for the update
        const txUpdate = db.transaction(RECORD_STORE, "readwrite");
        const storeUpdate = txUpdate.objectStore(RECORD_STORE);
        const reqUpdate = storeUpdate.get(Number(recordId)); // Re-fetch record to ensure fresh data
        reqUpdate.onsuccess = async () => {
          const updatedRecord = reqUpdate.result;
          if (!updatedRecord || !updatedRecord.attachments) {
            console.error(`Record ${recordId} not found during update`);
            alert("Record not found during update. Please try again.");
            return;
          }
          const updatedAttachment = updatedRecord.attachments[attachmentIndex];
          if (!updatedAttachment) {
            console.error(`Attachment at index ${attachmentIndex} not found during update`);
            alert("Attachment not found during update. Please try again.");
            return;
          }
          const updatedSignatures = (updatedAttachment.signatures || []).map((sig, idx) => {
            const timeInput = document.getElementById(`sigTime_${idx}`);
            let newTime = sig.signedAt;
            if (timeInput.value) {
              const newDate = new Date(timeInput.value);
              if (!isNaN(newDate.getTime())) {
                newTime = newDate.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
              } else {
                console.warn(`Invalid date input for signature ${idx + 1} by ${sig.username}: ${timeInput.value}`);
                alert(`Invalid date entered for ${sig.username}. Skipping update for this signature.`);
              }
            }
            return { ...sig, signedAt: newTime };
          });
          updatedAttachment.signatures = updatedSignatures;
          await storeUpdate.put(updatedRecord);
          console.log(`Signature timestamps updated for attachment ${updatedAttachment.fileName}:`, updatedSignatures);
          modal.remove();
          renderTable(false);
          alert("Signature timestamps updated successfully!");
        };
        reqUpdate.onerror = (e) => {
          console.error(`Failed to fetch record ${recordId} for update:`, e.target.error);
          alert("Failed to fetch record for update. Please try again.");
        };
      } catch (error) {
        console.error("Exception in updating signature timestamps:", error);
        alert("Error updating signature timestamps: " + error.message);
      }
    });
  };
  req.onerror = (e) => {
    console.error(`Failed to fetch record ${recordId}:`, e.target.error);
    alert("Failed to fetch record. Please try again.");
  };
}

async function renderTable(viewOnly = false) {
  console.log("Rendering table, viewOnly:", viewOnly, "isAdmin:", isAdmin, "isMasterAdmin:", isMasterAdmin, "currentUser:", currentUser);
  const tbody = document.querySelector("#fileTable tbody");
  if (!tbody) {
    console.error("Table body not found");
    alert("Table body not found. Please refresh the page.");
    return;
  }
  tbody.innerHTML = "";

  const existingAddFilesSection = document.getElementById("addFilesSection");
  if (existingAddFilesSection) {
    console.log("Removing existing addFilesSection");
    existingAddFilesSection.remove();
  }

  if (!currentUser && !viewOnly) {
    console.error("No user logged in for edit mode");
    return; // Gracefully exit without alert
  }

  try {
    const records = await getRecords();
    if (!records.length) {
      tbody.innerHTML = `<tr><td colspan="8">No records found.</td></tr>`;
      console.log("No records found");
      return;
    }

    if (viewOnly) {
      records.forEach(rec => {
        if (!(rec.id in collapsedRecords)) {
          collapsedRecords[rec.id] = true;
        }
      });
    }

    for (const [idx, rec] of records.entries()) {
      const id = rec.id;
      const attachments = rec.attachments || [];
      const isCollapsed = collapsedRecords[id] !== false;

      for (const [i, att] of attachments.entries()) {
        if (isCollapsed && i > 0) continue;

        att.requiredAdminsByLevel = Array.isArray(att.requiredAdminsByLevel) ? att.requiredAdminsByLevel : Array(att.requiredSignatures || 1).fill().map(() => []);
        att.files = Array.isArray(att.files) ? att.files : [];
        att.signatures = Array.isArray(att.signatures) ? att.signatures : [];
        att.status = att.status || "Pending";
        att.observation = att.observation || "";
        att.observationBy = att.observationBy || "";
        if (!rec.observation) rec.observation = "";

        console.log(`Rendering attachment ${att.fileName} for record ${id}, files: ${att.files.length}, observation: ${att.observation}, observationBy: ${att.observationBy}, signatures: ${att.signatures.length}, isCollapsed: ${isCollapsed}`);

        const tr = document.createElement("tr");

        const batchTd = document.createElement("td");
        batchTd.textContent = i === 0 ? (rec.batchNo || `BATCH-${idx + 1}`) : "";
        batchTd.style.verticalAlign = "top";
        tr.appendChild(batchTd);

        const nameTd = document.createElement("td");
        nameTd.style.verticalAlign = "top";
        nameTd.style.width = "30%";

        if (i === 0) {
          const nameDiv = document.createElement("div");
          nameDiv.style = "display: flex; align-items: center; gap: 6px;";
          if (viewOnly || !currentUser) {
            const label = document.createElement("strong");
            label.innerHTML = `${rec.fileName} <em>(${rec.category})</em>`;
            nameDiv.appendChild(label);
          } else {
            const nameIn = Object.assign(document.createElement("input"), {
              type: "text",
              value: rec.fileName,
              style: "width: 70%; font-weight: bold; border: 1px solid #ccc; border-radius: 4px; padding: 4px;",
              onchange() {
                console.log("File name changed:", this.value);
                rec.fileName = this.value.toUpperCase();
                updateRecord(id, rec).then(() => renderTable(viewOnly)).catch((e) => alert(`Failed to update file name: ${e.message}`));
              }
            });
            const catSpan = document.createElement("span");
            catSpan.innerHTML = `<em>(${rec.category})</em>`;
            nameDiv.appendChild(nameIn);
            nameDiv.appendChild(catSpan);
          }
          nameTd.appendChild(nameDiv);
        }

        const row = document.createElement("div");
        row.className = "att-row";
        row.style = "display:flex;align-items:center;gap:6px;padding:4px 0;";

        const link = document.createElement("a");
        link.href = "#";
        link.textContent = att.fileName || `File ${i + 1}`;
        link.setAttribute("data-uploaded-at", att.addedAt || "Unknown");
        if (att.files.length > 0) link.setAttribute("data-file-count", att.files.length);
        link.style = "text-decoration: underline; color: #007bff; cursor: pointer; font-weight: 500;";
        link.onclick = (e) => {
          e.preventDefault();
          console.log("Opening preview for attachment:", att.fileName);
          openPreview(att.files.map(f => f.dataURL));
        };

        row.appendChild(link);

        if (att.files.length > 0) {
          const fileInfo = document.createElement("span");
          fileInfo.textContent = ` (${att.files.length} files uploaded)`;
          fileInfo.className = "upload-info";
          row.appendChild(fileInfo);
        } else {
          const noFiles = document.createElement("span");
          noFiles.textContent = " (No files uploaded)";
          noFiles.className = "upload-info";
          row.appendChild(noFiles);
        }

        if (isAdmin && !viewOnly) {
          const deleteAttBtn = Object.assign(document.createElement("button"), {
            textContent: "×",
            style: "background-color: #dc3545; color: white; border: none; padding: 2px 6px; border-radius: 4px; cursor: pointer; font-weight: bold;",
            ariaLabel: `Delete attachment ${att.fileName}`,
          });
          deleteAttBtn.onclick = async () => {
            if (confirm(`Are you sure you want to delete attachment "${att.fileName}"? This action cannot be undone.`)) {
              console.log(`Deleting attachment ${att.fileName} from record ${id}`);
              rec.attachments.splice(i, 1);
              await updateRecord(id, rec);
              await renderTable(viewOnly);
              console.log(`Attachment ${att.fileName} deleted successfully`);
              alert(`Attachment "${att.fileName}" deleted successfully!`);
            }
          };
          row.appendChild(deleteAttBtn);

          if (att.files.length > 0) {
            const dropdown = document.createElement("div");
            dropdown.style = "position: relative; display: inline-block;";
            const menuBtn = Object.assign(document.createElement("button"), {
              textContent: "⋮",
              style: "background-color: #6c757d; color: white; border: none; padding: 2px 6px; border-radius: 4px; cursor: pointer; font-weight: bold;",
              ariaLabel: `Options for attachment ${att.fileName}`,
            });
            const menuContent = document.createElement("div");
            menuContent.style = "display: none; position: absolute; background-color: #f9f9f9; min-width: 160px; box-shadow: 0px 8px 16px 0px rgba(0,0,0,0.2); z-index: 1; border-radius: 4px;";
            att.files.forEach((file, fileIndex) => {
              const fileOption = document.createElement("a");
              fileOption.href = "#";
              fileOption.style = "color: black; padding: 8px 12px; text-decoration: none; display: block;";
              fileOption.textContent = `Delete ${file.originalFileName || `File ${fileIndex + 1}`}`;
              fileOption.onclick = async (e) => {
                e.preventDefault();
                if (confirm(`Are you sure you want to delete file "${file.originalFileName || `File ${fileIndex + 1}`}" from attachment "${att.fileName}"?`)) {
                  console.log(`Deleting file ${file.originalFileName} from attachment ${att.fileName}`);
                  att.files.splice(fileIndex, 1);
                  att.status = att.files.length === 0 ? "Pending" : att.status;
                  await updateRecord(id, rec);
                  await renderTable(viewOnly);
                  console.log(`File deleted successfully from attachment ${att.fileName}`);
                  alert(`File deleted successfully!`);
                }
              };
              menuContent.appendChild(fileOption);
            });
            menuBtn.onclick = () => {
              menuContent.style.display = menuContent.style.display === "block" ? "none" : "block";
            };
            dropdown.appendChild(menuBtn);
            dropdown.appendChild(menuContent);
            row.appendChild(dropdown);
            document.addEventListener("click", (e) => {
              if (!dropdown.contains(e.target)) {
                menuContent.style.display = "none";
              }
            });
          }
        }

        if (currentUser && !viewOnly) {
          const addBtn = Object.assign(document.createElement("button"), {
            textContent: "Add",
            style: "margin-left: 6px; background-color: #007bff; color: white; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer;",
            ariaLabel: "Add file to attachment",
          });
          const addInput = Object.assign(document.createElement("input"), {
            type: "file",
            multiple: true,
            style: "display: none;",
            id: `addInput-${id}-${i}`,
          });
          addBtn.onclick = () => {
            console.log("Add file button clicked for attachment:", att.fileName);
            addInput.click();
          };
          addInput.onchange = async () => {
            if (!addInput.files || addInput.files.length === 0) {
              console.log("No files selected for addition");
              return;
            }
            console.log(`Adding ${addInput.files.length} files to attachment ${att.fileName}`);
            const newFiles = await toAttachments([...addInput.files], rec.category, i);
            if (newFiles.length === 0) {
              console.log("No attachments created from selected files, possibly cancelled");
              alert("No files added: Operation cancelled or failed.");
              return;
            }
            if (att.files.length === 0) {
              att.files = newFiles.map(f => ({ ...f, fileName: att.fileName }));
              att.status = "Pending";
              att.requiredSignatures = newFiles[0].requiredSignatures;
              att.requiredAdminsByLevel = newFiles[0].requiredAdminsByLevel;
              att.signatures = [];
              console.log(`Added ${newFiles.length} files to empty attachment ${att.fileName}, Status: ${att.status}, requiredSignatures: ${att.requiredSignatures}, requiredAdminsByLevel:`, att.requiredAdminsByLevel);
            } else {
              att.files.push(...newFiles.map(f => ({ ...f, fileName: att.fileName })));
              att.status = "Pending";
              att.signatures = [];
              console.log(`Added ${newFiles.length} files to non-empty attachment ${att.fileName}, Status: ${att.status}, requiredSignatures: ${att.requiredSignatures}, requiredAdminsByLevel:`, att.requiredAdminsByLevel);
            }
            await updateRecord(id, rec);
            await renderTable(viewOnly);
            alert("Files added successfully!");
          };
          row.appendChild(addBtn);
          row.appendChild(addInput);
        }

        nameTd.appendChild(row);
        tr.appendChild(nameTd);

        const idTd = document.createElement("td");
        if (i === 0) {
          if (viewOnly || !currentUser) idTd.textContent = rec.fileId;
          else {
            const idIn = Object.assign(document.createElement("input"), {
              type: "text",
              value: rec.fileId,
              style: "width: 100%; border: 1px solid #ccc; border-radius: 4px; padding: 4px;",
              onchange() {
                console.log("File ID changed:", this.value);
                rec.fileId = this.value;
                updateRecord(id, rec).then(() => renderTable(viewOnly)).catch((e) => alert(`Failed to update file ID: ${e.message}`));
              }
            });
            idTd.appendChild(idIn);
          }
        }
        idTd.style.verticalAlign = "top";
        tr.appendChild(idTd);

        const stTd = document.createElement("td");
        stTd.className = "status-cell";
        stTd.setAttribute("data-status", att.status);
        if (viewOnly || !currentUser || !isAdmin) {
          stTd.textContent = att.status;
          stTd.style.fontWeight = "bold";
        } else {
          const statusSel = document.createElement("select");
          statusSel.style = "padding: 2px 6px; border: 1px solid #ccc; border-radius: 4px;";
          ["Pending", "In Review", "Approved", "Archived"].forEach((s) => {
            const opt = new Option(s, s, false, s === att.status);
            statusSel.appendChild(opt);
          });
          statusSel.onchange = () => {
            console.log(`Status changed for attachment ${att.fileName}: ${statusSel.value}`);
            rec.attachments[i].status = statusSel.value;
            updateRecord(id, rec).then(() => renderTable(viewOnly)).catch((e) => alert(`Failed to update status: ${e.message}`));
          };
          stTd.appendChild(statusSel);
        }
        tr.appendChild(stTd);

        const obsTd = document.createElement("td");
        obsTd.style.verticalAlign = "top";
        if (viewOnly || !currentUser || !isAdmin) {
          const obsDiv = document.createElement("div");
          obsDiv.textContent = att.observation || "";
          if (att.observation && att.observationBy) {
            const bySpan = document.createElement("span");
            bySpan.style = "display: block; font-size: 12px; color: #666;";
            bySpan.textContent = `By: ${att.observationBy}`;
            obsDiv.appendChild(bySpan);
          }
          obsTd.appendChild(obsDiv);
        } else {
          const obsDiv = document.createElement("div");
          obsDiv.style = "display: flex; align-items: center; gap: 6px;";
          const obsIn = Object.assign(document.createElement("input"), {
            type: "text",
            value: att.observation || "",
            style: "width: 100%; border: 1px solid #ccc; border-radius: 4px; padding: 4px;",
            placeholder: "Enter observation"
          });
          const saveBtn = Object.assign(document.createElement("button"), {
            textContent: "Save",
            style: "background-color: #28a745; color: white; border: none; padding: 2px 6px; border-radius: 4px; cursor: pointer; font-size: 12px;",
            ariaLabel: "Save observation"
          });
          saveBtn.onclick = async () => {
            const newObservation = obsIn.value.trim();
            console.log(`Save clicked for attachment ${att.fileName}, new observation: ${newObservation}, by: ${currentUser}`);
            att.observation = newObservation;
            att.observationBy = newObservation ? currentUser : "";
            att.status = "Pending";
            att.signatures = [];
            console.log(`Cleared signatures for attachment ${att.fileName}, new status: ${att.status}, observationBy: ${att.observationBy}`);
            await updateRecord(id, rec);
            showSignatureRequirementModal(att.requiredSignatures || 1, att.requiredAdminsByLevel, att.fileName, async (requiredSignatures, requiredAdminsByLevel, selectedFileName) => {
              if (requiredSignatures === null || requiredAdminsByLevel === null || selectedFileName === null) {
                console.log(`Re-signing cancelled for attachment ${att.fileName}`);
                return;
              }
              for (let j = 0; j < requiredSignatures; j++) {
                if (!requiredAdminsByLevel[j] || requiredAdminsByLevel[j].length === 0) {
                  alert(`Please select at least one admin for Level ${j + 1}.`);
                  console.log(`Invalid admin selection for Level ${j + 1} in re-signing`);
                  return;
                }
              }
              att.requiredSignatures = requiredSignatures;
              att.requiredAdminsByLevel = requiredAdminsByLevel;
              att.fileName = selectedFileName;
              console.log(`Re-signing set for attachment ${att.fileName}, requiredSignatures: ${requiredSignatures}, requiredAdminsByLevel:`, requiredAdminsByLevel, `new fileName: ${selectedFileName}`);
              await updateRecord(id, rec);
              await renderTable(viewOnly);
              alert("Observation saved and signatures reset. Please re-sign as required.");
            });
          };
          obsDiv.appendChild(obsIn);
          obsDiv.appendChild(saveBtn);
          if (att.observation && att.observationBy) {
            const bySpan = document.createElement("span");
            bySpan.style = "display: block; font-size: 12px; color: #666;";
            bySpan.textContent = `By: ${att.observationBy}`;
            obsDiv.appendChild(bySpan);
          }
          obsTd.appendChild(obsDiv);
        }
        tr.appendChild(obsTd);

        const sigTd = document.createElement("td");
        sigTd.style.verticalAlign = "top";

        const reqAdminDiv = document.createElement("div");
        reqAdminDiv.style = "margin-bottom: 8px;";
        const validSignatures = att.signatures || [];

        let allLevelsSigned = true;
        const signaturesByLevel = Array(att.requiredSignatures).fill().map(() => []);
        validSignatures.forEach(sig => {
          if (sig.level !== undefined && sig.level < att.requiredSignatures) {
            signaturesByLevel[sig.level].push(sig);
          }
        });

        att.requiredAdminsByLevel.forEach((levelAdmins, levelIndex) => {
          if (levelIndex >= att.requiredSignatures) return;
          const levelDiv = document.createElement("div");
          levelDiv.style = "margin: 4px 0; display: flex; align-items: center; gap: 6px;";
          const levelSignatures = signaturesByLevel[levelIndex];
          const hasValidSignature = levelSignatures.length > 0 && (levelAdmins.length === 0 || levelSignatures.some(sig => levelAdmins.includes(sig.username)));

          if (!hasValidSignature) allLevelsSigned = false;

          if (hasValidSignature) {
            levelSignatures.forEach(sig => {
              if (levelAdmins.length === 0 || levelAdmins.includes(sig.username)) {
                const sigDiv = document.createElement("div");
                sigDiv.style = "display: flex; align-items: center; gap: 6px;";
                const sigImg = document.createElement("img");
                sigImg.src = sig.dataURL;
                sigImg.style = "width: 50px; height: 25px; object-fit: contain; border: 1px solid #ddd;";
                sigImg.onclick = () => openPreview([sig.dataURL]);
                sigDiv.appendChild(sigImg);
                sigDiv.innerHTML += `<span>LEVEL ${levelIndex + 1}: ${sig.username} (${sig.signedAt})</span>`;
                levelDiv.appendChild(sigDiv);
              }
            });
          } else {
            const adminText = levelAdmins.length > 0 ? levelAdmins.join(", ") : "No admins assigned";
            levelDiv.innerHTML = `<strong>LEVEL ${levelIndex + 1}:</strong> ${adminText} <span style="color: #dc3545;">PENDING</span>`;
          }
          reqAdminDiv.appendChild(levelDiv);
        });
        console.log(`Displaying signature levels for attachment ${att.fileName}:`, att.requiredAdminsByLevel, "Signatures by level:", signaturesByLevel);

        sigTd.appendChild(reqAdminDiv);

        if (isAdmin && !viewOnly) {
          const canSignLevel = att.requiredAdminsByLevel.findIndex((levelAdmins, levelIndex) => {
            if (levelIndex >= att.requiredSignatures) return false;
            for (let priorLevel = 0; priorLevel < levelIndex; priorLevel++) {
              if (priorLevel >= att.requiredSignatures) break;
              const priorLevelAdmins = att.requiredAdminsByLevel[priorLevel] || [];
              const priorLevelSignatures = signaturesByLevel[priorLevel];
              const hasPriorLevelSignature = priorLevelSignatures.length > 0 && (priorLevelAdmins.length === 0 || priorLevelSignatures.some(sig => priorLevelAdmins.includes(sig.username)));
              if (!hasPriorLevelSignature) {
                return false;
              }
            }
            return levelAdmins.includes(currentUser) && !signaturesByLevel[levelIndex].some(sig => sig.username === currentUser);
          });

          if (canSignLevel !== -1) {
            const signBtnDiv = document.createElement("div");
            signBtnDiv.style = "margin-top: 10px;";

            const signBtn = Object.assign(document.createElement("button"), {
              textContent: `Add My Signature (Level ${canSignLevel + 1})`,
              style: "background-color: #28a745; color: white; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer;",
              ariaLabel: `Sign attachment for level ${canSignLevel + 1}`
            });

            const signInput = Object.assign(document.createElement("input"), {
              type: "file",
              accept: "image/*",
              style: "display: none;",
              id: `signInput-${id}-${i}-${canSignLevel}`
            });

            signBtn.onclick = () => {
              console.log(`Add My Signature clicked for attachment ${att.fileName}, level ${canSignLevel + 1} by ${currentUser}`);
              signInput.click();
            };

            signInput.onchange = async () => {
              if (!signInput.files[0]) {
                console.log("No signature file selected");
                return;
              }
              const signature = await toSignature(signInput.files[0], canSignLevel);
              if (!signature) {
                alert("Failed to process signature file. Please try again.");
                return;
              }
              att.signatures.push(signature);
              const allLevelsSignedNow = att.requiredAdminsByLevel.every((levelAdmins, levelIdx) => {
                if (levelIdx >= att.requiredSignatures) return true;
                const levelSignatures = signaturesByLevel[levelIdx];
                if (levelIdx === canSignLevel) {
                  levelSignatures.push(signature);
                }
                return levelAdmins.length === 0 || levelSignatures.some(sig => levelAdmins.includes(sig.username));
              });
              att.status = allLevelsSignedNow ? "Approved" : "Pending";
              console.log(`Signature added to attachment ${att.fileName} for level ${canSignLevel + 1}, Status updated to: ${att.status}, Signatures: ${att.signatures.length}/${att.requiredSignatures}`);
              await updateRecord(id, rec);
              await renderTable(viewOnly);
              alert(`Signature added successfully for Level ${canSignLevel + 1}!`);
            };

            signBtnDiv.appendChild(signBtn);
            signBtnDiv.appendChild(signInput);
            sigTd.appendChild(signBtnDiv);
          }
        }

        if (isMasterAdmin && att.signatures.length > 0) {
  const editSigBtn = Object.assign(document.createElement("button"), {
    textContent: "Edit Signatures",
    style: "background-color: #ffc107; color: black; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; margin-top: 10px;",
    ariaLabel: `Edit signatures for attachment ${att.fileName}`
  });
  editSigBtn.onclick = () => {
    console.log(`Edit Signatures clicked for attachment ${att.fileName}`);
    showEditSignaturesModal(id, i);
  };
  sigTd.appendChild(editSigBtn);
}
        if (allLevelsSigned && att.observation) {
          console.log(
            `All required admins have signed for attachment ${att.fileName} (Record ${id}). ` +
            `Clearing observation. Signatures: ${validSignatures.length}/${att.requiredSignatures}, ` +
            `Admins: ${validSignatures.map(sig => sig.username).join(", ")}, Levels: ${JSON.stringify(att.requiredAdminsByLevel)}`
          );

          const originalState = {
            observation: att.observation,
            observationBy: att.observationBy,
            status: att.status
          };

          att.observation = "";
          att.observationBy = "";
          att.status = "Approved";

          try {
            console.log("Validating update prerequisites:", { db: !!db, id, rec: !!rec, recordStore: RECORD_STORE });
            if (!db) {
              throw new Error("Database is not initialized. Ensure openDB completed successfully.");
            }
            if (!id || !rec || typeof id !== "number" || !rec.attachments) {
              throw new Error(`Invalid record data: id=${id}, rec=${JSON.stringify(rec)}`);
            }

            await updateRecord(id, rec);
            alert(`Observation cleared for attachment "${att.fileName}" as all required signatures have been collected. Status set to Approved.`);
          } catch (error) {
            console.error(`Failed to update record ${id} after clearing observation for ${att.fileName}:`, error);
            att.observation = originalState.observation;
            att.observationBy = originalState.observationBy;
            att.status = originalState.status;
            alert(`Failed to save changes for attachment "${att.fileName}": ${error.message}. Changes reverted. Please try again.`);
            try {
              await renderTable(viewOnly);
            } catch (renderError) {
              console.error("Failed to re-render table after error:", renderError);
              alert("Failed to refresh table. Please reload the page.");
            }
          }
        }

        tr.appendChild(sigTd);

        const actTd = document.createElement("td");
        if (i === 0) {
          const downloadAllBtn = Object.assign(document.createElement("button"), {
            textContent: "Download All",
            style: "background-color: #17a2b8; color: white; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; margin-right: 6px;",
            ariaLabel: "Download all attachments for record"
          });
          downloadAllBtn.onclick = async () => {
            console.log(`Download All clicked for record ${id}`);
            await downloadAllAttachments(rec);
          };
          actTd.appendChild(downloadAllBtn);

          if (isAdmin && !viewOnly) {
            const delRec = Object.assign(document.createElement("button"), {
              className: "delete-btn",
              textContent: "Delete Record",
              style: "background-color: #dc3545; color: white; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; margin-right: 6px;",
              ariaLabel: "Delete record",
            });
            delRec.onclick = () => {
              if (confirm("Are you sure you want to delete this record and all its attachments?")) {
                deleteRecord(id).then(() => renderTable(viewOnly)).catch((e) => alert(`Failed to delete record: ${e.message}`));
              }
            };
            actTd.appendChild(delRec);
          }

          const toggleBtn = Object.assign(document.createElement("button"), {
            textContent: isCollapsed ? "Show Files" : "Hide Files",
            style: "margin-left: 6px; background-color: #6c757d; color: white; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer;",
            ariaLabel: isCollapsed ? "Show all attachments" : "Hide attachments",
          });
          toggleBtn.onclick = () => {
            collapsedRecords[id] = !collapsedRecords[id];
            console.log(`Toggled record ${id} to ${collapsedRecords[id] ? "collapsed" : "expanded"}`);
            renderTable(viewOnly);
          };
          actTd.appendChild(toggleBtn);
        }

        tr.appendChild(actTd);
        tbody.appendChild(tr);
      }
    }

    if (currentUser && !viewOnly) {
      console.log("Creating addFilesSection for edit view");
      const addFilesSection = document.createElement("div");
      addFilesSection.id = "addFilesSection";
      addFilesSection.style = "margin-top: 20px; display: flex; gap: 10px; align-items: center;";
      addFilesSection.innerHTML = `
        <select id="recordSelect" style="padding: 4px; border: 1px solid #ccc; border-radius: 4px;">
          <option value="" disabled selected>Select a record</option>
          ${records.map(rec => `<option value="${rec.id}">${rec.fileName}</option>`).join("")}
          <option value="new">Create New Record</option>
        </select>
        <input type="file" id="fileInput" multiple style="display: none;">
        <button id="addFilesBtn" style="background-color: #28a745; color: white; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer;">Add Files</button>
      `;

      const recordSelect = addFilesSection.querySelector("#recordSelect");
      const fileInput = addFilesSection.querySelector("#fileInput");
      const addFilesBtn = addFilesSection.querySelector("#addFilesBtn");

      addFilesBtn.onclick = async () => {
        const recordId = recordSelect.value;
        if (!fileInput.files || fileInput.files.length === 0) {
          console.log("No files selected for addition");
          alert("Please select at least one file to add.");
          fileInput.click();
          return;
        }

        console.log(`Add Files button clicked, recordId: ${recordId}, files count: ${fileInput.files.length}`);
        const attachments = await toAttachments([...fileInput.files], "Default", 0);

        if (attachments.length === 0) {
          console.log("No attachments created, possibly cancelled in signature modal");
          alert("No files added: Operation cancelled or failed.");
          return;
        }

        try {
          if (recordId && recordId !== "new") {
            const tx = db.transaction(RECORD_STORE, "readwrite");
            const store = tx.objectStore(RECORD_STORE);
            const req = store.get(Number(recordId));
            req.onsuccess = async () => {
              const existingRecord = req.result;
              if (existingRecord) {
                existingRecord.attachments.push(...attachments);
                await store.put(existingRecord);
                console.log(`Attachments added to existing record ${recordId}`);
                await renderTable(viewOnly);
                alert("Files added to the selected record successfully!");
              }
            };
            req.onerror = (e) => {
              console.error(`Failed to fetch record ${recordId}:`, e.target.error);
              alert("Failed to fetch record. Please try again.");
            };
          } else {
            const newRecord = {
              category: "Default",
              batchNo: "",
              fileName: `FILE_${new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }).replace(/\//g, "-")}`,
              fileId: `ID_${Date.now()}`,
              attachments: attachments,
              observation: "",
              addedAt: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
            };
            await saveRecord(newRecord);
            console.log("New record saved:", newRecord);
            await renderTable(viewOnly);
            alert("New record created with files successfully!");
          }
          recordSelect.value = "";
          fileInput.value = "";
        } catch (error) {
          console.error("Failed to save record or update:", error);
          alert(`Failed to add files: ${error.message}. Please try again.`);
        }
      };

      fileInput.onchange = () => {
        console.log(`File input changed, selected ${fileInput.files.length} files`);
        addFilesBtn.disabled = !fileInput.files.length;
        if (fileInput.files.length > 0) {
          addFilesBtn.click(); // Trigger the process immediately after file selection
        }
      };

      document.body.appendChild(addFilesSection);
    }

  } catch (error) {
    console.error("Render table failed:", error);
    alert(`Failed to render table: ${error.message}. Please try again.`);
  }
}

async function downloadAllAttachments(record) {
  if (!record || !record.attachments || record.attachments.length === 0) {
    console.log("No attachments to download for record:", record);
    alert("No attachments available to download.");
    return;
  }

  const zip = new JSZip();
  const attachments = record.attachments.flatMap(att => att.files.map(file => ({
    dataURL: file.dataURL,
    fileName: file.originalFileName || att.fileName
  })));

  for (const [index, att] of attachments.entries()) {
    const base64Data = att.dataURL.replace(/^data:[^;]+;base64,/, "");
    zip.file(`${record.fileName}_${index + 1}_${att.fileName}`, base64Data, { base64: true });
  }

  try {
    const content = await zip.generateAsync({ type: "blob" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(content);
    link.download = `${record.fileName}_attachments_${new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }).replace(/\//g, "-")}.zip`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    console.log(`Downloaded all attachments for ${record.fileName}`);
    alert("All attachments downloaded as ZIP!");
  } catch (error) {
    console.error("Failed to generate ZIP:", error);
    alert(`Failed to download attachments: ${error.message}. Please try again.`);
  }
}function openPreview(dataURLs) {
  const overlay = document.getElementById("previewOverlay");
  const content = document.getElementById("previewContent");

  if (!overlay || !content) {
    console.error("Preview elements not found");
    alert("Preview elements not found. Please refresh the page.");
    return;
  }

  content.innerHTML = "";

  try {
    if (!Array.isArray(dataURLs) || dataURLs.length === 0) {
      content.innerHTML = "<p>No files to preview.</p>";
      overlay.style.display = "flex";
      return;
    }

    dataURLs.forEach(dataURL => {
      const byteString = atob(dataURL.split(',')[1]);
      const mimeString = dataURL.split(',')[0].split(':')[1].split(';')[0];
      const ab = new ArrayBuffer(byteString.length);
      const ia = new Uint8Array(ab);
      for (let i = 0; i < byteString.length; i++) ia[i] = byteString.charCodeAt(i);
      const blob = new Blob([ab], { type: mimeString });
      const url = URL.createObjectURL(blob);

      if (mimeString.includes("image/")) {
        const img = document.createElement("img");
        img.src = url;
        img.style.maxWidth = "100%";
        img.style.maxHeight = "80vh";
        img.style.margin = "10px";
        content.appendChild(img);
      } else if (mimeString.includes("application/pdf")) {
        const iframe = document.createElement("iframe");
        iframe.src = url;
        iframe.style.width = "100%";
        iframe.style.height = "80vh";
        iframe.style.border = "none";
        iframe.style.margin = "10px";
        content.appendChild(iframe);
      } else {
        const msg = document.createElement("p");
        msg.textContent = `Preview not supported for this file type: ${mimeString}`;
        msg.style.color = "black";
        msg.style.margin = "10px";
        content.appendChild(msg);

        const downloadLink = document.createElement("a");
        downloadLink.href = url;
        downloadLink.download = `download.${mimeString.split('/')[1]}`;
        downloadLink.textContent = "Download this file";
        downloadLink.style.display = "block";
        downloadLink.style.margin = "10px 0";
        downloadLink.style.color = "#007bff";
        downloadLink.style.textDecoration = "underline";
        content.appendChild(downloadLink);
      }
    });

    overlay.style.display = "flex";
    console.log("Preview opened with", dataURLs.length, "files");
  } catch (error) {
    console.error("Preview failed:", error);
    content.innerHTML = "<p>Error loading preview. Please try again.</p>";
    overlay.style.display = "flex";
  }
}

function closePreviewHandler() {
  console.log("Preview close button clicked");
  const overlay = document.getElementById("previewOverlay");
  if (overlay) {
    overlay.style.display = "none";
  } else {
    console.error("Preview overlay not found");
  }
}

window.toggleMenu = function() {
  const menu = document.getElementById("menuOptions");
  if (menu) {
    menu.style.display = menu.style.display === "block" ? "none" : "block";
    console.log("Menu toggled, display:", menu.style.display);
  } else {
    console.error("Menu options element not found");
  }
};

async function showView(view) {
  console.log("Showing view:", view, "isAdmin:", isAdmin, "currentUser:", currentUser);
  const homeView = document.getElementById("homeView");
  const uploadForm = document.getElementById("uploadForm");
  const fileTable = document.getElementById("fileTable");
  const menuOptions = document.getElementById("menuOptions");
  const backgroundImage = document.querySelector(".background-image");
  const body = document.body;

  if (!homeView || !uploadForm || !fileTable || !menuOptions || !backgroundImage) {
    console.error("View elements or background image not found");
    alert("View elements or background image not found. Please refresh the page.");
    return;
  }

  // Remove addFilesSection for all views to ensure it doesn't persist
  const existingAddFilesSection = document.getElementById("addFilesSection");
  if (existingAddFilesSection) {
    console.log(`Removing addFilesSection before switching to view: ${view}`);
    existingAddFilesSection.remove();
  } else {
    console.log(`No addFilesSection found before switching to view: ${view}`);
  }

  // Hide all views and menu options initially
  homeView.style.display = "none";
  uploadForm.style.display = "none";
  fileTable.style.display = "none";
  menuOptions.style.display = "none";

  try {
    if (view === "home") {
      homeView.style.display = "block";
      body.classList.remove("plain-background");
      backgroundImage.style.display = "block";
      await renderTable(true); // viewOnly = true for home view
    } else if (view === "add") {
      if (!currentUser) {
        alert("Please log in to add records.");
        console.log("Add view blocked: no user logged in");
        return;
      }
      uploadForm.style.display = "block";
      body.classList.add("plain-background");
      backgroundImage.style.display = "none";
      const categorySelect = document.getElementById("category");
      categorySelect.innerHTML = `
        <option value="" disabled selected>Select a category</option>
        ${CATEGORIES.map(cat => `<option value="${cat}">${cat}</option>`).join("")}
      `;
    } else if (view === "view") {
      fileTable.style.display = "table";
      await renderTable(true); // viewOnly = true for view mode
      body.classList.add("plain-background");
      backgroundImage.style.display = "none";
    } else if (view === "edit") {
      if (!currentUser) {
        alert("Please log in to edit records.");
        console.log("Edit view blocked: no user logged in");
        return;
      }
      fileTable.style.display = "table";
      await renderTable(false); // viewOnly = false for edit mode, will create addFilesSection
      body.classList.add("plain-background");
      backgroundImage.style.display = "none";
    } else if (view === "editTitles") {
      if (!isAdmin) {
        alert("Only admins can edit titles.");
        console.log("Edit titles blocked: not logged in as admin");
        return;
      }
      showTitleEditModal();
      body.classList.add("plain-background");
      backgroundImage.style.display = "none";
    }
  } catch (error) {
    console.error(`Failed to show ${view} view:`, error);
    alert(`Failed to load ${view} view: ${error.message || error}. Please try again.`);
  }
}

document.getElementById("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const username = document.getElementById("username").value;
  const password = document.getElementById("password").value;

  if (username === "user" && password === "user123") {
    isAdmin = false;
    currentUser = username;
    alert("Logged in as User");
    console.log("User login successful:", username);
    document.getElementById("loginForm").style.display = "none";
    await showView("home");
  } else {
    alert("Invalid user credentials. Use 'user'/'user123' for user login. For admin, use the menu option.");
    console.log("User login failed:", username);
  }
});

function showAdminLogin() {
  const existingModal = document.getElementById("adminLoginForm");
  if (existingModal) {
    console.log("Admin login modal already exists, removing and recreating");
    existingModal.remove();
  }

  const adminLoginForm = document.createElement("div");
  adminLoginForm.id = "adminLoginForm";
  adminLoginForm.className = "modal-form";
  adminLoginForm.style = "max-width: 300px; padding: 15px;";
  adminLoginForm.innerHTML = `
    <h3 style="font-size: 18px; margin-bottom: 10px;">Admin Login</h3>
    <form id="adminLoginFormInner">
      <label for="adminUsername" style="font-size: 14px;">Username:</label>
      <input type="text" id="adminUsername" required style="width: 100%; padding: 4px; font-size: 14px;"><br/>
      <label for="adminPassword" style="font-size: 14px;">Password:</label>
      <input type="password" id="adminPassword" required style="width: 100%; padding: 4px; font-size: 14px;"><br/>
      <button type="submit" style="background-color: #28a745; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer;">Login</button>
      <button type="button" onclick="document.getElementById('adminLoginForm').remove();" style="background-color: #dc3545; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer; margin-left: 10px;">Cancel</button>
    </form>
  `;
  document.body.appendChild(adminLoginForm);

  const form = document.getElementById("adminLoginFormInner");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = document.getElementById("adminUsername").value.trim();
    const password = document.getElementById("adminPassword").value;

    if (!username || !password) {
      alert("Please enter both username and password.");
      console.log("Admin login failed: Username or password missing");
      return;
    }

    try {
      const tx = db.transaction(ADMIN_STORE, "readonly");
      const store = tx.objectStore(ADMIN_STORE);
      const req = store.get(username);

      req.onsuccess = async () => {
        const admin = req.result;
        if (admin && admin.password === password) {
          isAdmin = true;
          currentUser = username;
          alert(`Logged in as ${username}`);
          console.log("Admin login successful:", username);
          adminLoginForm.remove();
          await showView("home");
        } else {
          alert("Invalid admin credentials.");
          console.log("Admin login failed: Invalid credentials for", username);
        }
      };

      req.onerror = (e) => {
        console.error("Error checking admin credentials:", e.target.error);
        alert("Error checking admin credentials. Please try again.");
      };
    } catch (error) {
      console.error("Admin login failed:", error);
      alert("Failed to process admin login. Please try again.");
    }
  }, { once: true });
}

function showAdminLogin() {
  const existingModal = document.getElementById("adminLoginForm");
  if (existingModal) {
    console.log("Admin login modal already exists, removing and recreating");
    existingModal.remove();
  }

  const adminLoginForm = document.createElement("div");
  adminLoginForm.id = "adminLoginForm";
  adminLoginForm.className = "modal-form";
  adminLoginForm.style = "max-width: 300px; padding: 15px;";
  adminLoginForm.innerHTML = `
    <h3 style="font-size: 18px; margin-bottom: 10px;">Admin Login</h3>
    <form id="adminLoginFormInner">
      <label for="adminUsername" style="font-size: 14px;">Username:</label>
      <input type="text" id="adminUsername" required style="width: 100%; padding: 4px; font-size: 14px;"><br/>
      <label for="adminPassword" style="font-size: 14px;">Password:</label>
      <input type="password" id="adminPassword" required style="width: 100%; padding: 4px; font-size: 14px;"><br/>
      <button type="submit" style="background-color: #28a745; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer;">Login</button>
      <button type="button" onclick="document.getElementById('adminLoginForm').remove();" style="background-color: #dc3545; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer; margin-left: 10px;">Cancel</button>
    </form>
  `;
  document.body.appendChild(adminLoginForm);

  const form = document.getElementById("adminLoginFormInner");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = document.getElementById("adminUsername").value.trim();
    const password = document.getElementById("adminPassword").value;

    if (!username || !password) {
      alert("Please enter both username and password.");
      console.log("Admin login failed: Username or password missing");
      return;
    }

    try {
      const tx = db.transaction(ADMIN_STORE, "readonly");
      const store = tx.objectStore(ADMIN_STORE);
      const req = store.get(username);

      req.onsuccess = async () => {
        const admin = req.result;
        if (admin && admin.password === password) {
          isAdmin = true;
          currentUser = username;
          alert(`Logged in as ${username}`);
          console.log("Admin login successful:", username);
          adminLoginForm.remove();
          await showView("home");
        } else {
          alert("Invalid admin credentials.");
          console.log("Admin login failed: Invalid credentials for", username);
        }
      };

      req.onerror = (e) => {
        console.error("Error checking admin credentials:", e.target.error);
        alert("Error checking admin credentials. Please try again.");
      };
    } catch (error) {
      console.error("Admin login failed:", error);
      alert("Failed to process admin login. Please try again.");
    }
  }, { once: true });
}
function showAdminCreation() {
  getAdmins().then(() => {
    const existingForm = document.getElementById("adminCreationForm");
    if (existingForm) {
      console.log("Removing existing admin creation form");
      existingForm.remove();
    }

    const adminCreationForm = document.createElement("div");
    adminCreationForm.id = "adminCreationForm";
    adminCreationForm.className = "modal-form";
    adminCreationForm.style = "max-width: 300px; padding: 15px;";
    adminCreationForm.innerHTML = `
      <h3 style="font-size: 18px; margin-bottom: 10px;">Admin Management</h3>
      <form id="adminCreationFormInner">
        <label for="newAdminUsername" style="font-size: 14px;">New Username:</label>
        <input type="text" id="newAdminUsername" required style="width: 100%; padding: 4px; font-size: 14px;"><br/>
        <label for="newAdminPassword" style="font-size: 14px;">Password:</label>
        <input type="password" id="newAdminPassword" required style="width: 100%; padding: 4px; font-size: 14px;"><br/>
        <button type="submit" style="background-color: #28a745; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer; margin-top: 10px;">Create</button>
        <label for="deleteAdminUsername" style="font-size: 14px; margin-top: 10px;">Delete Admin:</label>
        <select id="deleteAdminUsername" style="width: 100%; padding: 4px; font-size: 14px;">
          ${admins.length > 0
            ? admins.map(admin => `<option value="${admin.username}">${admin.username}</option>`).join("")
            : `<option value="" disabled>No admins available</option>`}
        </select><br/>
        <label for="deleteAdminCode" style="font-size: 14px;">Confirm Code:</label>
        <input type="password" id="deleteAdminCode" required style="width: 100%; padding: 4px; font-size: 14px;"><br/>
        <button type="button" onclick="deleteAdminAction();" style="background-color: #dc3545; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer; margin-top: 10px;">Delete</button>
        <button type="button" onclick="document.getElementById('adminCreationForm').remove();" style="background-color: #6c757d; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer; margin-left: 10px;">Cancel</button>
      </form>
    `;
    console.log("Admin creation form rendered");
    document.body.appendChild(adminCreationForm);

    window.createAdmin = async () => {
      const usernameInput = document.getElementById("newAdminUsername");
      const passwordInput = document.getElementById("newAdminPassword");

      if (!usernameInput || !passwordInput) {
        console.error("Form elements not found:", {
          usernameInput: !!usernameInput,
          passwordInput: !!passwordInput
        });
        alert("Form elements not found. Please refresh the page and try again.");
        return;
      }

      const username = usernameInput.value.trim();
      const password = passwordInput.value;

      if (!username) {
        console.log("Admin creation failed: Username is empty after trimming");
        alert("Please enter a valid username (non-empty and not just whitespace).");
        return;
      }
      if (!password) {
        console.log("Admin creation failed: Password is empty");
        alert("Please enter a password.");
        return;
      }

      console.log("Attempting to create admin:", { username });

      try {
        await addAdmin({
          username,
          password,
          createdAt: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
        });
        await getAdmins();
        alert(`Admin ${username} created successfully!`);
        console.log("Admin creation successful:", username);
        document.getElementById("adminCreationForm").remove();
        showAdminCreation();
      } catch (error) {
        console.error("Admin creation failed:", error);
        alert(`Failed to create admin: ${error}`);
      }
    };

    const form = document.getElementById("adminCreationFormInner");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      await window.createAdmin();
    });

    window.deleteAdminAction = async () => {
      const username = document.getElementById("deleteAdminUsername").value;
      const code = document.getElementById("deleteAdminCode").value;
      const FIXED_CODE = "secureAdmin123";
      if (!username) {
        alert("Please select an admin to delete.");
        console.log("Delete blocked: No admin selected");
        return;
      }
      if (username === currentUser) {
        alert("Cannot delete the currently logged-in admin.");
        console.log("Delete blocked: Attempting to delete current user");
        return;
      }
      if (code !== FIXED_CODE) {
        alert("Incorrect code. Deletion aborted.");
        console.log("Delete blocked: Incorrect code entered");
        return;
      }
      if (confirm(`Are you sure you want to delete admin ${username}? This action cannot be undone.`)) {
        try {
          await deleteAdmin(username);
          await getAdmins();
          alert(`Admin ${username} deleted successfully!`);
          console.log("Admin deletion successful:", username);
          document.getElementById("adminCreationForm").remove();
          showAdminCreation();
        } catch (error) {
          console.error("Admin deletion failed:", error);
          alert("Failed to delete admin. Please try again.");
        }
      }
    };
  }).catch(error => {
    console.error("Failed to fetch admins for modal:", error);
    alert("Error loading admin list. Please try again.");
  });
}

window.addEventListener("DOMContentLoaded", async () => {
  try {
    await openDB();
    await getAdmins();
    await ensureDefaultAdmin();
    await renderTable(true);

    const previewClose = document.getElementById("previewClose");
    if (previewClose) {
      previewClose.removeEventListener("click", closePreviewHandler);
      previewClose.addEventListener("click", closePreviewHandler);
      console.log("Preview close button event listener attached");
    } else {
      console.error("Preview close button not found");
    }

    const uploadForm = document.getElementById("uploadForm");
    if (uploadForm) {
      const form = uploadForm.querySelector("form");
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!currentUser) {
          alert("Please log in to add records.");
          console.log("Form submission blocked: no user logged in");
          return;
        }
        const category = document.getElementById("category").value;
        const fileName = document.getElementById("fileName").value.toUpperCase();
        const fileId = document.getElementById("fileId").value;
        const batchNo = document.getElementById("batchNo").value;
        const status = document.getElementById("status").value;
        const files = document.getElementById("fileInput")?.files;

        try {
          let attachments = [];
          const attachmentCount = ATTACHMENT_COUNTS[category] || 0;
          if (files && files.length > 0) {
            attachments = await toAttachments(files, category, 0);
            if (attachments.length === 0) {
              console.log("No attachments created from selected files");
              alert("Failed to process selected files. Please try again.");
              return;
            }
            attachments = attachments.map((att, i) => {
              const newAtt = createEmptyAttachment(i, category);
              newAtt.files = [att];
              newAtt.status = "Pending";
              newAtt.requiredSignatures = att.requiredSignatures;
              newAtt.requiredAdminsByLevel = att.requiredAdminsByLevel;
              return newAtt;
            });
            for (let i = attachments.length; i < attachmentCount; i++) {
              attachments.push(createEmptyAttachment(i, category));
            }
            const record = {
              fileName,
              fileId,
              batchNo,
              category,
              status,
              attachments,
              observation: ""
            };
            console.log("Saving new record with attachments:", record);
            await saveRecord(record);
            await renderTable(false);
            alert("Record added successfully with " + attachments.length + " attachments!");
            console.log("Record added:", { fileName, fileId, batchNo, category, attachments: attachments.length });
            form.reset();
          } else {
            attachments = Array.from({ length: attachmentCount }, (_, i) => createEmptyAttachment(i, category));
            const record = {
              fileName,
              fileId,
              batchNo,
              category,
              status,
              attachments,
              observation: ""
            };
            console.log("Saving new record with empty attachments:", record);
            await saveRecord(record);
            await renderTable(false);
            alert("Record added successfully with " + attachmentCount + " empty attachments!");
            console.log("Record added:", { fileName, fileId, batchNo, category, attachments: attachments.length });
            form.reset();
          }
        } catch (error) {
          console.error("Failed to save record:", error);
          alert("Failed to save record: " + error.message);
        }
      });
    } else {
      console.error("Upload form not found");
      alert("Upload form not found. Please refresh the page.");
    }
  } catch (error) {
    console.error("Initialization failed:", error);
    alert(`Failed to initialize application: ${error.message || error}. Please try again.`);
  }
});