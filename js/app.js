import { auth, db } from './firebase-config.js';
import { collection, addDoc, onSnapshot, query, orderBy, doc, deleteDoc, updateDoc, where, getDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { signOut, onAuthStateChanged, updateProfile } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

// --- ១. កំណត់ Editor (Word Style) ---
const quill = new Quill('#editor', {
    theme: 'snow',
    placeholder: 'សរសេរមេរៀនប្អូននៅទីនេះ...',
    modules: { 
        toolbar: [
            [{ 'header': [1, 2, false] }], 
            ['bold', 'italic', 'underline'], 
            [{ 'color': [] }], 
            [{ 'list': 'ordered'}, { 'list': 'bullet' }], 
            ['blockquote', 'code-block'], 
            ['clean']
        ] 
    }
});

let currentFolder = 'all';
let userRole = 'member';
let editMode = false;
let editId = null;

// --- ២. Login & Role Check ---
onAuthStateChanged(auth, async (user) => {
    if (!user) { window.location.href = "index.html"; }
    else {
        const userDoc = await getDoc(doc(db, "users", user.uid));
        if (userDoc.exists()) userRole = userDoc.data().role;
        
        document.getElementById('userAvatar').src = user.photoURL || `https://ui-avatars.com/api/?name=${user.email}&background=0D8ABC&color=fff`;

        if (userRole !== 'admin') {
            document.getElementById('adminFolderPanel')?.remove();
            document.getElementById('adminEditor')?.remove();
        }
        loadFolders();
        loadNotes();
    }
});

// --- ៣. Smart Search Logic ---
document.getElementById('searchInput')?.addEventListener('input', (e) => {
    const term = e.target.value.toLowerCase();
    const noteCards = document.querySelectorAll('.note-card');
    let hasResult = false;

    noteCards.forEach(card => {
        const text = card.innerText.toLowerCase();
        if (text.includes(term)) {
            card.style.display = 'block';
            hasResult = true;
        } else {
            card.style.display = 'none';
        }
    });
});

// --- ៤. Favorite & Save Functions ---
window.toggleFavorite = async (id, currentStatus) => {
    try {
        await updateDoc(doc(db, "notes", id), { isFavorite: !currentStatus });
    } catch (e) { console.error(e); }
};

document.getElementById('btnSave')?.addEventListener('click', async () => {
    const content = quill.root.innerHTML;
    if (quill.getText().trim() === "") return alert("សូមសរសេរអ្វីមួយសិន!");
    const fId = document.getElementById('folderSelect').value;
    const st = document.getElementById('statusSelect').value;

    try {
        if (editMode) {
            await updateDoc(doc(db, "notes", editId), { content, folderId: fId, status: st });
            editMode = false; document.getElementById('btnSave').innerText = "រក្សាទុកមេរៀន";
        } else {
            await addDoc(collection(db, "notes"), { 
                content, folderId: fId, status: st, 
                isFavorite: false, createdAt: new Date(), userId: auth.currentUser.uid 
            });
        }
        quill.setContents([]);
    } catch (e) { alert(e.message); }
});

// --- ៥. Load Notes with Copy & Favorite Buttons ---
function loadNotes() {
    let q = query(collection(db, "notes"), orderBy("createdAt", "desc"));
    if (userRole === 'member') q = query(collection(db, "notes"), where("status", "==", "public"), orderBy("createdAt", "desc"));
    
    onSnapshot(q, (snap) => {
        const list = document.getElementById('noteList');
        if (snap.empty) {
            list.innerHTML = `<div class="text-center py-20 text-gray-400"><i class="fas fa-folder-open fa-3x mb-4 opacity-20"></i><p>មិនទាន់មានមេរៀននៅឡើយទេ</p></div>`;
            return;
        }
        list.innerHTML = "";
        snap.forEach(d => {
            const n = d.data();
            if (currentFolder !== 'all' && n.folderId !== currentFolder) return;
            
            const isFav = n.isFavorite ? 'text-yellow-400' : 'text-gray-300';

            list.innerHTML += `
                <div class="note-card bg-white p-6 rounded-3xl shadow-sm border-l-4 ${n.status === 'public' ? 'border-blue-500' : 'border-red-400'} transition hover:shadow-md">
                    <div class="flex justify-between items-start mb-4">
                        <div class="ql-editor p-0 flex-1 text-gray-700">${n.content}</div>
                        <button onclick="toggleFavorite('${d.id}', ${n.isFavorite})" class="ml-4 text-xl ${isFav} hover:scale-125 transition">
                            <i class="fas fa-star"></i>
                        </button>
                    </div>
                    
                    <div class="flex justify-between items-center pt-4 border-t border-gray-50">
                        <div class="flex gap-2">
                            <button onclick="copyNote('${d.id}')" class="text-xs bg-gray-100 text-gray-600 px-3 py-1.5 rounded-lg hover:bg-blue-50 hover:text-blue-600 transition">
                                <i class="fas fa-copy mr-1"></i> ចម្លង
                            </button>
                        </div>

                        ${userRole === 'admin' ? `
                        <div class="flex gap-4">
                            <button onclick="editNote('${d.id}', \`${n.content.replace(/`/g, '\\`').replace(/\$/g, '\\$')}\`, '${n.folderId}', '${n.status}')" class="text-orange-400 text-sm font-bold">កែ</button>
                            <button onclick="deleteNote('${d.id}')" class="text-red-300 text-sm font-bold">លុប</button>
                        </div>` : ''}
                    </div>
                    <div id="text-${d.id}" class="hidden">${quill.getText()}</div>
                </div>`;
        });
    });
}

// --- ៦. Helper Functions ---
window.copyNote = (id) => {
    const el = document.createElement('textarea');
    const content = document.querySelector(`#noteList [onclick*="${id}"]`).closest('.note-card').querySelector('.ql-editor').innerText;
    el.value = content;
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
    alert("បានចម្លងអត្ថបទមេរៀនរួចរាល់!");
};

window.filterByFolder = (id, name) => { 
    currentFolder = id; 
    document.getElementById('currentViewTitle').innerText = name; 
    loadNotes(); 
};

window.deleteNote = async (id) => { if(confirm("លុបមេរៀននេះ?")) await deleteDoc(doc(db, "notes", id)); };
window.deleteFolder = async (id) => { if(confirm("លុប Folder និងមេរៀនក្នុងនេះ?")) await deleteDoc(doc(db, "folders", id)); };

window.editNote = (id, content, fId, st) => {
    editMode = true; editId = id; quill.root.innerHTML = content;
    document.getElementById('folderSelect').value = fId;
    document.getElementById('statusSelect').value = st;
    document.getElementById('btnSave').innerText = "Update មេរៀន";
    window.scrollTo({top: 0, behavior: 'smooth'});
};

// Folder Logic
async function loadFolders() {
    onSnapshot(collection(db, "folders"), (snap) => {
        const list = document.getElementById('folderList');
        const select = document.getElementById('folderSelect');
        if(!list) return;
        list.innerHTML = `<button onclick="filterByFolder('all', 'មេរៀនទាំងអស់')" class="w-full text-left p-2.5 hover:bg-blue-50 rounded-xl flex items-center text-blue-600 font-bold transition"><i class="fas fa-layer-group mr-3"></i> ទាំងអស់</button>`;
        if(select) select.innerHTML = `<option value="general">📁 ទូទៅ</option>`;
        snap.forEach(d => {
            const f = d.data();
            list.innerHTML += `
                <div class="group flex items-center justify-between p-1 hover:bg-gray-100 rounded-xl transition">
                    <button onclick="filterByFolder('${d.id}', '${f.name}')" class="flex-1 text-left p-1.5 text-gray-500 text-sm truncate">
                        <i class="fas fa-folder mr-3 text-yellow-500"></i> ${f.name}
                    </button>
                    ${userRole === 'admin' ? `<button onclick="deleteFolder('${d.id}')" class="opacity-0 group-hover:opacity-100 text-red-300 px-2 hover:text-red-500"><i class="fas fa-times-circle"></i></button>` : ''}
                </div>`;
            if(select) select.innerHTML += `<option value="${d.id}">📁 ${f.name}</option>`;
        });
    });
}

// Dark Mode & Profile
document.getElementById('darkControl').onclick = () => {
    document.body.classList.toggle('dark-mode');
    localStorage.setItem('theme', document.body.classList.contains('dark-mode') ? 'dark' : 'light');
};
if(localStorage.getItem('theme') === 'dark') document.body.classList.add('dark-mode');

document.getElementById('profileTrigger').onclick = () => {
    const u = auth.currentUser;
    document.getElementById('editDisplayName').value = u.displayName || "";
    document.getElementById('editPhotoURL').value = u.photoURL || "";
    document.getElementById('previewAvatar').src = u.photoURL || `https://ui-avatars.com/api/?name=${u.email}`;
    document.getElementById('profileModal').classList.remove('hidden');
};
document.getElementById('btnCancel').onclick = () => document.getElementById('profileModal').classList.add('hidden');
document.getElementById('btnUpdateProfile').onclick = async () => {
    await updateProfile(auth.currentUser, { displayName: document.getElementById('editDisplayName').value, photoURL: document.getElementById('editPhotoURL').value });
    await updateDoc(doc(db, "users", auth.currentUser.uid), { displayName: document.getElementById('editDisplayName').value, photoURL: document.getElementById('editPhotoURL').value });
    location.reload();
};

document.getElementById('btnAddFolder')?.addEventListener('click', async () => {
    const name = document.getElementById('newFolderName').value;
    if(name) await addDoc(collection(db, "folders"), { name, userId: auth.currentUser.uid });
    document.getElementById('newFolderName').value = "";
});
document.getElementById('btnLogout').onclick = () => signOut(auth);