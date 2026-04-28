import { auth, db } from './firebase-config.js';
import { collection, addDoc, onSnapshot, query, orderBy, doc, deleteDoc, updateDoc, where, getDoc, getDocs } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
// --- អថេរសម្រាប់គ្រប់គ្រងស្ថានភាព ---
let currentFolder = 'all';
let unsubscribeNotes = null;
let editMode = false;
let editId = null;
let userRole = 'member'; // លំនាំដើមជា Member

// ១. ត្រួតពិនិត្យការ Login និងឆែកសិទ្ធិ (Role)
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "index.html";
    } else {
        try {
            // ទាញយក Role ពី Firestore
            const userDoc = await getDoc(doc(db, "users", user.uid));
            if (userDoc.exists()) {
                userRole = userDoc.data().role;
            }

            // ប្រសិនបើមិនមែន Admin ទេ លាក់ផ្នែកខ្លះនៃ UI
            if (userRole !== 'admin') {
                const sidebarAdd = document.querySelector('aside .pt-4');
                const mainEditor = document.querySelector('main .bg-white');
                if (sidebarAdd) sidebarAdd.style.display = 'none';
                if (mainEditor) mainEditor.style.display = 'none';
            }

            loadFolders(); 
            loadNotes();
        } catch (error) {
            console.error("Error fetching user role:", error);
            loadFolders(); 
            loadNotes();
        }
    }
});

// ២. គ្រប់គ្រង Folder
document.getElementById('btnAddFolder')?.addEventListener('click', async () => {
    const name = document.getElementById('newFolderName').value.trim();
    if (name) {
        await addDoc(collection(db, "folders"), { 
            name: name, 
            userId: auth.currentUser.uid 
        });
        document.getElementById('newFolderName').value = "";
    }
});

async function loadFolders() {
    const list = document.getElementById('folderList');
    const select = document.getElementById('folderSelect');

    // ១. ទាញយកមេរៀនដែលជា Public ទាំងអស់ដើម្បីដឹងថា Folder ណាខ្លះគួរបង្ហាញ
    let publicFolderIds = new Set();
    if (userRole === 'member') {
        const notesSnapshot = await getDocs(query(collection(db, "notes"), where("status", "==", "public")));
        notesSnapshot.forEach(doc => {
            publicFolderIds.add(doc.data().folderId);
        });
    }

    // ២. Listen ទៅលើ Collection Folders
    onSnapshot(collection(db, "folders"), (snap) => {
        list.innerHTML = `<button onclick="filterByFolder('all', 'មេរៀនទាំងអស់')" class="w-full text-left p-2.5 hover:bg-blue-50 rounded-xl flex items-center text-blue-600 font-bold transition"><i class="fas fa-layer-group mr-3"></i> មេរៀនទាំងអស់</button>`;
        if (select) select.innerHTML = `<option value="general">📁 ទូទៅ (General)</option>`;

        snap.forEach(d => {
            const f = d.data();
            
            // លក្ខខណ្ឌបង្ហាញ៖ បើជា Admin បង្ហាញទាំងអស់ បើជា Member បង្ហាញតែ Folder ណាដែលមានមេរៀន Public
            const shouldShow = (userRole === 'admin') || publicFolderIds.has(d.id);

            if (shouldShow) {
                const deleteBtn = userRole === 'admin' ? `
                    <button onclick="deleteFolder('${d.id}', '${f.name}')" class="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-500 transition px-2">
                        <i class="fas fa-trash-alt text-[10px]"></i>
                    </button>` : '';

                list.innerHTML += `
                    <div class="group flex items-center justify-between p-2 hover:bg-gray-100 rounded-xl cursor-pointer transition">
                        <div onclick="filterByFolder('${d.id}', '${f.name}')" class="flex items-center text-gray-600 flex-1 truncate pr-2">
                            <i class="fas fa-folder text-yellow-500 mr-3"></i><span class="truncate text-sm">${f.name}</span>
                        </div>
                        ${deleteBtn}
                    </div>`;
                
                if (select) select.innerHTML += `<option value="${d.id}">📁 ${f.name}</option>`;
            }
        });
    });
}
window.deleteFolder = async (id, name) => {
    if (confirm(`លុប Folder "${name}" មែនទេ? មេរៀននឹងមិនបាត់ទេ។`)) {
        await deleteDoc(doc(db, "folders", id));
        if (currentFolder === id) filterByFolder('all', 'មេរៀនទាំងអស់');
    }
};

// ៣. រក្សាទុក និង កែសម្រួលមេរៀន (សម្រាប់តែ Admin)
document.getElementById('btnSave')?.addEventListener('click', async () => {
    const text = document.getElementById('noteInput').value.trim();
    const fId = document.getElementById('folderSelect').value;
    const st = document.getElementById('statusSelect').value;
    const btn = document.getElementById('btnSave');

    if (text) {
        if (editMode) {
            await updateDoc(doc(db, "notes", editId), { content: text, folderId: fId, status: st });
            editMode = false; editId = null;
            btn.innerText = "រក្សាទុក"; 
            btn.className = "bg-blue-600 text-white px-8 py-2.5 rounded-xl font-bold hover:bg-blue-700 transition shadow-lg active:scale-95";
        } else {
            await addDoc(collection(db, "notes"), { 
                content: text, 
                folderId: fId, 
                status: st, 
                createdAt: new Date(), 
                userId: auth.currentUser.uid 
            });
        }
        document.getElementById('noteInput').value = "";
    }
});

// ៤. បង្ហាញមេរៀនតាមសិទ្ធិ
function loadNotes() {
    if (unsubscribeNotes) unsubscribeNotes();

    let q;
    if (userRole === 'member') {
        // បើជា Member ឱ្យឃើញតែមេរៀន Public ប៉ុណ្ណោះ
        q = query(collection(db, "notes"), where("status", "==", "public"), orderBy("createdAt", "desc"));
    } else {
        // បើជា Admin អាចមើលតាម Folder
        if (currentFolder !== 'all') {
            q = query(collection(db, "notes"), where("folderId", "==", currentFolder), orderBy("createdAt", "desc"));
        } else {
            q = query(collection(db, "notes"), orderBy("createdAt", "desc"));
        }
    }

    unsubscribeNotes = onSnapshot(q, (snap) => {
        const list = document.getElementById('noteList');
        list.innerHTML = "";
        snap.forEach(d => {
            const n = d.data();
            
            const actions = userRole === 'admin' ? `
                <div class="flex flex-col gap-3">
                    <button onclick="editNote('${d.id}', \`${n.content}\`, '${n.folderId}', '${n.status}')" class="text-gray-300 hover:text-orange-500 transition"><i class="fas fa-edit"></i></button>
                    <button onclick="deleteNote('${d.id}')" class="text-gray-300 hover:text-red-400 transition"><i class="fas fa-trash"></i></button>
                </div>` : '';

            list.innerHTML += `
                <div class="bg-white p-5 rounded-2xl shadow-sm border-l-4 ${n.status === 'public' ? 'border-blue-500' : 'border-red-400 bg-red-50/30'} mb-4 transition hover:shadow-md">
                    <div class="flex justify-between gap-4">
                        <p class="text-gray-700 whitespace-pre-wrap flex-1 leading-relaxed">${n.content}</p>
                        ${actions}
                    </div>
                    <div class="mt-4 pt-3 border-t flex items-center text-[10px] text-gray-400 font-bold uppercase tracking-widest">
                        <span class="${n.status === 'public' ? 'text-blue-500' : 'text-red-500'}">${n.status}</span>
                        <span class="mx-2">•</span>
                        <span>${new Date(n.createdAt?.toDate()).toLocaleString()}</span>
                    </div>
                </div>`;
        });
    });
}

// ៥. មុខងារជំនួយ
window.editNote = (id, content, fId, st) => {
    editMode = true; editId = id;
    document.getElementById('noteInput').value = content;
    document.getElementById('folderSelect').value = fId;
    document.getElementById('statusSelect').value = st;
    const btn = document.getElementById('btnSave');
    btn.innerText = "ធ្វើបច្ចុប្បន្នភាព"; 
    btn.className = "bg-orange-500 text-white px-8 py-2.5 rounded-xl font-bold transition shadow-lg active:scale-95";
    window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.deleteNote = async (id) => { if (confirm("លុបមេរៀននេះមែនទេ?")) await deleteDoc(doc(db, "notes", id)); };
window.filterByFolder = (id, name) => { currentFolder = id; document.getElementById('currentViewTitle').innerText = name; loadNotes(); };

// Search & Dark Mode
document.getElementById('searchInput').addEventListener('input', (e) => {
    const term = e.target.value.toLowerCase();
    document.querySelectorAll('#noteList > div').forEach(card => {
        const text = card.querySelector('p').innerText.toLowerCase();
        card.style.display = text.includes(term) ? 'block' : 'none';
    });
});

const darkBtn = document.getElementById('darkControl');
if (localStorage.getItem('theme') === 'dark') document.body.classList.add('dark-mode');
darkBtn?.addEventListener('click', () => {
    document.body.classList.toggle('dark-mode');
    const isDark = document.body.classList.contains('dark-mode');
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
    const icon = document.getElementById('darkIcon');
    if (icon) icon.className = isDark ? 'fas fa-sun' : 'fas fa-moon';
});

document.getElementById('btnLogout').addEventListener('click', () => signOut(auth));