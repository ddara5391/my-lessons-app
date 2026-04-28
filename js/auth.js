import { auth, db } from './firebase-config.js';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { doc, setDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const msg = document.getElementById('message');

// --- ១. មុខងារចូលប្រើ (Login) ---
document.getElementById('btnLogin').addEventListener('click', async () => {
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
        msg.innerText = "សូមបំពេញអ៊ីមែល និងលេខសម្ងាត់!";
        return;
    }

    try {
        await signInWithEmailAndPassword(auth, email, password);
        window.location.href = "dashboard.html";
    } catch (error) {
        msg.innerText = "ការចូលប្រើមិនត្រឹមត្រូវ! សូមឆែកអ៊ីមែល ឬលេខសម្ងាត់ឡើងវិញ។";
    }
});

// --- ២. មុខងារចុះឈ្មោះ (Signup) ---
document.getElementById('btnSignup').addEventListener('click', async () => {
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
        msg.innerText = "សូមបំពេញព័ត៌មានឱ្យបានគ្រប់គ្រាន់!";
        return;
    }

    try {
        // ក. បង្កើត User ក្នុង Firebase Auth
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;

        // ខ. បង្កើតទិន្នន័យ User ក្នុង Firestore Collection "users" និងកំណត់ឱ្យជា Member
        await setDoc(doc(db, "users", user.uid), {
            email: email,
            role: "member", // គ្រប់គ្នាដែលចុះឈ្មោះខ្លួនឯងគឺជា Member
            createdAt: new Date()
        });

        alert("ចុះឈ្មោះជោគជ័យ! ប្អូននឹងក្លាយជាសមាជិក (Member)។");
        window.location.href = "dashboard.html";

    } catch (error) {
        if (error.code === 'auth/email-already-in-use') {
            msg.innerText = "អ៊ីមែលនេះមានគេប្រើរួចហើយ!";
        } else {
            msg.innerText = "កំហុស៖ " + error.message;
        }
    }
});