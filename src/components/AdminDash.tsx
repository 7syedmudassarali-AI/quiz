import { useState, useEffect, FormEvent, useRef, ChangeEvent } from "react";
import * as XLSX from "xlsx";
import { 
  getSecondaryAuth, 
  createUserWithEmailAndPassword,
  db
} from "../lib/firebase";
import { doc, getDocFromServer } from "firebase/firestore";
import { api } from "../lib/api";
import { UserProfile, UserRole, Section } from "../types";
import { 
  Users, 
  GraduationCap, 
  Search, 
  Filter, 
  Tag, 
  Plus, 
  X, 
  CheckCircle2,
  Trash2,
  ShieldCheck,
  Briefcase,
  UserPlus,
  Loader2,
  AlertTriangle
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface Props {
  user: UserProfile;
}

export default function AdminDash({ user }: Props) {
  const isOwner = user.email === "7syedmudassarali@gmail.com" || user.email === "syed.mudassaralishah13@gmail.com";

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [newSectionName, setNewSectionName] = useState("");
  const [isCreatingSection, setIsCreatingSection] = useState(false);
  const [sectionError, setSectionError] = useState<string | null>(null);
  const [sectionToDelete, setSectionToDelete] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<UserRole | "all">("all");
  const [loading, setLoading] = useState(true);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [bulkSections, setBulkSections] = useState<string[]>([]);
  const [isBulkUpdating, setIsBulkUpdating] = useState(false);

  // New User Form State
  const [isAddingUser, setIsAddingUser] = useState(false);
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserPass, setNewUserPass] = useState("");
  const [newName, setNewName] = useState("");
  const [newUserRole, setNewUserRole] = useState<UserRole>(isOwner ? "admin" : "student");
  const [formError, setFormError] = useState<string | null>(null);
  const [userDeleteConfirm, setUserDeleteConfirm] = useState<string | null>(null);

  // Bulk Upload State
  const [isBulkUploadingFile, setIsBulkUploadingFile] = useState(false);
  const [bulkUploadError, setBulkUploadError] = useState<string | null>(null);
  const [bulkUploadProgress, setBulkUploadProgress] = useState({ current: 0, total: 0 });
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Bulk Delete State
  const [isBulkDeletingFile, setIsBulkDeletingFile] = useState(false);
  const [bulkDeleteError, setBulkDeleteError] = useState<string | null>(null);
  const [bulkDeleteProgress, setBulkDeleteProgress] = useState({ current: 0, total: 0 });
  const bulkDeleteFileInputRef = useRef<HTMLInputElement>(null);

  // Database Connection Diagnostic State (Both Firestore and Cloudflare D1)
  const [dbStatus, setDbStatus] = useState<{
    firestore: {
      status: "connected" | "error" | "checking";
      error: string | null;
    };
    d1: {
      configured: boolean;
      status: string;
      error: string | null;
      activeDatabase: string;
    };
  }>({
    firestore: { status: "checking", error: null },
    d1: { configured: false, status: "none", error: null, activeDatabase: "sqlite" }
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const [uList, sList] = await Promise.all([
        api.getUsers(),
        api.getSections()
      ]);
      setUsers(uList);
      if (isOwner) {
        setSections(sList);
      } else {
        setSections(sList.filter(s => s.adminUid === user.uid));
      }

      // Verify connection to Google Firestore
      let fsStatus: "connected" | "error" = "connected";
      let fsError: string | null = null;
      try {
        await getDocFromServer(doc(db, "test", "connection"));
      } catch (error: any) {
        const errMsg = error?.message || String(error);
        if (errMsg.includes("client is offline") || errMsg.includes("failed-precondition")) {
          fsStatus = "error";
          fsError = errMsg;
        } else {
          // If Firestore responds (even with permission-denied), we are connected!
          fsStatus = "connected";
        }
      }

      // Verify connection to Cloudflare D1
      let d1Configured = false;
      let d1StatusVal = "none";
      let d1ErrorMsg: string | null = null;
      let activeDatabase = "sqlite";
      
      try {
        const response = await fetch("/api/health");
        if (response.ok) {
          const health = await response.json();
          d1Configured = health.d1?.configured || false;
          d1StatusVal = health.d1?.status || "none";
          d1ErrorMsg = health.d1?.error || null;
          activeDatabase = health.database || "sqlite";
        }
      } catch (err: any) {
        d1ErrorMsg = err.message || String(err);
        d1StatusVal = "network_error";
      }

      setDbStatus({
        firestore: { status: fsStatus, error: fsError },
        d1: { configured: d1Configured, status: d1StatusVal, error: d1ErrorMsg, activeDatabase }
      });
    } catch (err) {
      console.error("Failed to load admin data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const createSection = async (e: FormEvent) => {
    e.preventDefault();
    const name = newSectionName.trim();
    if (!name || sections.some(s => s.name === name)) return;
    
    setIsCreatingSection(true);
    setSectionError(null);
    try {
      const sectionId = `${user.uid}_${name.replace(/\s+/g, '_')}`;
      await api.saveSection({ 
        id: sectionId,
        name, 
        adminUid: user.uid,
        createdAt: Date.now() 
      });
      setNewSectionName("");
      loadData();
    } catch (err: any) {
      setSectionError("Failed to establish section protocol.");
      console.error(err);
    } finally {
      setIsCreatingSection(false);
    }
  };

  const deleteSectionRecord = async (sectionId: string) => {
    if (sectionToDelete !== sectionId) {
      setSectionToDelete(sectionId);
      setTimeout(() => setSectionToDelete(null), 4000);
      return;
    }

    try {
      await api.deleteSection(sectionId);
      setSectionToDelete(null);
      loadData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!newUserEmail || !newUserPass || !newName) return;
    
    setFormError(null);
    
    // Validate student email domain
    if (newUserRole === "student" && !newUserEmail.toLowerCase().endsWith("@student.uet.edu.pk")) {
      setFormError("Student identities must utilize the @student.uet.edu.pk protocol.");
      return;
    }

    setIsAddingUser(true);
    const emailLower = newUserEmail.trim().toLowerCase();

    try {
      const secondaryAuth = getSecondaryAuth();
      let uid = "";
      const existingProfile = users.find(u => u.email.trim().toLowerCase() === emailLower);

      try {
        const userCredential = await createUserWithEmailAndPassword(secondaryAuth, emailLower, newUserPass.trim());
        uid = userCredential.user.uid;
        await secondaryAuth.signOut();
        console.log("Account established in Firebase console:", uid);
      } catch (authErr: any) {
        if (authErr.code === "auth/email-already-in-use") {
          uid = existingProfile?.uid || `id_${emailLower.replace(/[^a-zA-Z0-9]/g, '_')}`;
        } else {
          throw authErr;
        }
      }

      const currentAllowedAdmins = existingProfile?.allowedAdminUids || [];
      const updatedAllowedAdmins = isOwner ? currentAllowedAdmins : Array.from(new Set([...currentAllowedAdmins, user.uid]));

      const profile: UserProfile = {
        ...(existingProfile || {}),
        uid,
        email: emailLower,
        displayName: existingProfile?.displayName || newName.trim(),
        photoURL: existingProfile?.photoURL || "",
        role: existingProfile?.role || (isOwner ? "admin" : newUserRole),
        allowedAdminUids: updatedAllowedAdmins,
        createdAt: existingProfile?.createdAt || Date.now()
      };
      
      await api.saveUser(profile);
      
      setNewUserEmail("");
      setNewUserPass("");
      setNewName("");
      loadData();
      alert("Account active and registered in the portal registry.");
    } catch (err: any) {
      console.error(err);
      setFormError(err.message || "Credential orchestration failure.");
    } finally {
      setIsAddingUser(false);
    }
  };

  const downloadTemplate = () => {
    const templateData = [
      { name: "John Doe", email: "john@student.uet.edu.pk", password: "password123" },
      { name: "Jane Smith", email: "jane@student.uet.edu.pk", password: "password123" }
    ];
    const ws = XLSX.utils.json_to_sheet(templateData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Students");
    XLSX.writeFile(wb, "student_enrollment_template.xlsx");
  };

  const downloadDeleteTemplate = () => {
    const templateData = [
      { email: "john@student.uet.edu.pk" },
      { email: "jane@student.uet.edu.pk" }
    ];
    const ws = XLSX.utils.json_to_sheet(templateData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Students_To_Delete");
    XLSX.writeFile(wb, "student_delete_template.xlsx");
  };

  const handleBulkUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsBulkUploadingFile(true);
    setBulkUploadError(null);
    setBulkUploadProgress({ current: 0, total: 0 });

    try {
      const reader = new FileReader();
      reader.onload = async (evt) => {
        try {
          const binaryStr = evt.target?.result;
          const wb = XLSX.read(binaryStr, { type: 'binary' });
          const wsname = wb.SheetNames[0];
          const ws = wb.Sheets[wsname];
          const data = XLSX.utils.sheet_to_json(ws) as any[];

          if (data.length === 0) {
            setBulkUploadError("No data records found in file.");
            setIsBulkUploadingFile(false);
            return;
          }

          setBulkUploadProgress({ current: 0, total: data.length });
          const secondaryAuth = getSecondaryAuth();

          let successCount = 0;

          for (let i = 0; i < data.length; i++) {
            const row = data[i];
            
            // Look for keys case-insensitively
            const emailKey = Object.keys(row).find(k => k.toLowerCase().includes("email"));
            const passwordKey = Object.keys(row).find(k => k.toLowerCase().includes("pass"));
            const nameKey = Object.keys(row).find(k => k.toLowerCase().includes("name"));

            const emailLower = emailKey && row[emailKey] ? String(row[emailKey]).trim().toLowerCase() : "";
            const password = passwordKey && row[passwordKey] ? String(row[passwordKey]) : "password123";
            const displayName = nameKey && row[nameKey] ? String(row[nameKey]).trim() : "Student";

            if (!emailLower || !emailLower.endsWith("@student.uet.edu.pk")) continue;

            try {
              let uid = "";
              const existingProfile = users.find(u => u.email.trim().toLowerCase() === emailLower);

              try {
                const userCredential = await createUserWithEmailAndPassword(secondaryAuth, emailLower, password);
                uid = userCredential.user.uid;
                await secondaryAuth.signOut();
              } catch (authErr: any) {
                if (authErr.code === "auth/email-already-in-use") {
                  uid = existingProfile?.uid || `id_${emailLower.replace(/[^a-zA-Z0-9]/g, '_')}`;
                } else {
                  continue;
                }
              }

              const currentAllowedAdmins = existingProfile?.allowedAdminUids || [];
              const updatedAllowedAdmins = Array.from(new Set([...currentAllowedAdmins, user.uid]));

              const profile: UserProfile = {
                ...(existingProfile || {}),
                uid,
                email: emailLower,
                displayName: existingProfile?.displayName || displayName,
                photoURL: existingProfile?.photoURL || "",
                role: "student",
                allowedAdminUids: updatedAllowedAdmins,
                createdAt: existingProfile?.createdAt || Date.now()
              };
              await api.saveUser(profile);
              successCount++;
            } catch (err) {
              console.error(err);
            }
            setBulkUploadProgress(prev => ({ ...prev, current: i + 1 }));
          }

          alert(`Bulk Enrollment Finalized. Success: ${successCount}`);
          loadData();
          if (fileInputRef.current) fileInputRef.current.value = "";
        } catch (err) {
          setBulkUploadError("Data parsing failure.");
        } finally {
          setIsBulkUploadingFile(false);
        }
      };
      reader.readAsBinaryString(file);
    } catch (err) {
      setBulkUploadError("File orchestration failure.");
      setIsBulkUploadingFile(false);
    }
  };

  const handleBulkDelete = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!window.confirm("Are you sure you want to permanently delete all matching student records listed in this file? This action cannot be undone.")) {
      if (bulkDeleteFileInputRef.current) bulkDeleteFileInputRef.current.value = "";
      return;
    }

    setIsBulkDeletingFile(true);
    setBulkDeleteError(null);
    setBulkDeleteProgress({ current: 0, total: 0 });

    try {
      const reader = new FileReader();
      reader.onload = async (evt) => {
        try {
          const binaryStr = evt.target?.result;
          const wb = XLSX.read(binaryStr, { type: 'binary' });
          const wsname = wb.SheetNames[0];
          const ws = wb.Sheets[wsname];
          const data = XLSX.utils.sheet_to_json(ws) as any[];

          if (data.length === 0) {
            setBulkDeleteError("No data records found in file.");
            setIsBulkDeletingFile(false);
            return;
          }

          setBulkDeleteProgress({ current: 0, total: data.length });
          let successCount = 0;

          for (let i = 0; i < data.length; i++) {
            const row = data[i];
            
            // Find any key in the row that contains "email" (case-insensitive)
            const emailKey = Object.keys(row).find(k => k.toLowerCase().includes("email"));
            const rawEmail = emailKey ? row[emailKey] : null;
            const emailLower = rawEmail ? String(rawEmail).trim().toLowerCase() : "";

            if (!emailLower) continue;

            const targetUser = users.find(u => {
              const uEmailLower = u.email.trim().toLowerCase();
              if (uEmailLower !== emailLower) return false;
              if (isOwner) {
                return u.role === "admin";
              } else {
                return u.role === "student" || u.role === "professor";
              }
            });

            if (targetUser) {
              try {
                if (!isOwner) {
                  const remainingAdmins = (targetUser.allowedAdminUids || []).filter(aid => aid !== user.uid);
                  if (remainingAdmins.length > 0) {
                    await api.saveUser({
                      ...targetUser,
                      allowedAdminUids: remainingAdmins
                    });
                    successCount++;
                    continue;
                  }
                }

                await api.deleteUser(targetUser.uid);
                successCount++;
              } catch (err) {
                console.error(`Failed to delete user ${emailLower}:`, err);
              }
            }
            setBulkDeleteProgress(prev => ({ ...prev, current: i + 1 }));
          }

          alert(`Bulk Student Delete Finalized. Successfully Deleted: ${successCount}`);
          loadData();
          if (bulkDeleteFileInputRef.current) bulkDeleteFileInputRef.current.value = "";
        } catch (err) {
          setBulkDeleteError("Data parsing failure.");
        } finally {
          setIsBulkDeletingFile(false);
        }
      };
      reader.readAsBinaryString(file);
    } catch (err) {
      setBulkDeleteError("File orchestration failure.");
      setIsBulkDeletingFile(false);
    }
  };

  const deleteUserRecord = async (uid: string, email: string) => {
    if (email === "7syedmudassarali@gmail.com" || email === "syed.mudassaralishah13@gmail.com") {
      alert("System Overload Prevention.");
      return;
    }

    if (userDeleteConfirm !== uid) {
      setUserDeleteConfirm(uid);
      setTimeout(() => setUserDeleteConfirm(null), 3000);
      return;
    }

    try {
      const u = users.find(x => x.uid === uid);
      if (u && !isOwner) {
        const remainingAdmins = (u.allowedAdminUids || []).filter(aid => aid !== user.uid);
        if (remainingAdmins.length > 0) {
          await api.saveUser({
            ...u,
            allowedAdminUids: remainingAdmins
          });
          setUserDeleteConfirm(null);
          loadData();
          return;
        }
      }

      await api.deleteUser(uid);
      setUserDeleteConfirm(null);
      loadData();
    } catch (err) {
      console.error(err);
    }
  };

  const toggleStudentSection = async (uid: string, sectionId: string, isSelected: boolean) => {
    try {
      const u = users.find(x => x.uid === uid);
      if (!u) return;
      
      const newSections = isSelected 
        ? (u.sections || []).filter(s => s !== sectionId)
        : [...(u.sections || []), sectionId];
        
      await api.saveUser({ ...u, sections: newSections });
      loadData();
    } catch (err) {
      console.error(err);
    }
  };

  const addAssignedSection = async (uid: string, sectionId: string) => {
    if (!sectionId) return;
    try {
      const u = users.find(x => x.uid === uid);
      if (!u) return;
      
      await api.saveUser({ 
        ...u, 
        assignedSections: [...(u.assignedSections || []), sectionId]
      });
      loadData();
    } catch (err) {
      console.error(err);
    }
  };

  const removeAssignedSection = async (uid: string, sectionId: string) => {
    try {
      const u = users.find(x => x.uid === uid);
      if (!u) return;
      
      await api.saveUser({ 
        ...u, 
        assignedSections: (u.assignedSections || []).filter(s => s !== sectionId)
      });
      loadData();
    } catch (err) {
      console.error(err);
    }
  };

  const managedUsers = users.filter(u => {
    if (u.uid === user.uid) return false;
    if (isOwner) {
      // Super admin can ONLY manage and delete other admin accounts
      return u.role === "admin";
    } else {
      // Standard admin can manage students and professors they are allowed to manage, but NOT other admin accounts
      return (u.role === "student" || u.role === "professor") && (u.allowedAdminUids || []).includes(user.uid);
    }
  });

  const filteredUsers = managedUsers.filter(u => {
    const matchesSearch = u.email.toLowerCase().includes(searchQuery.toLowerCase()) || 
                         u.displayName?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesRole = roleFilter === "all" || u.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  const handleBulkAssign = async () => {
    if (bulkSections.length === 0 || selectedUserIds.length === 0) return;
    setIsBulkUpdating(true);
    try {
      const promises = selectedUserIds.map(uid => {
        const u = users.find(x => x.uid === uid);
        if (!u) return Promise.resolve();
        const newSections = Array.from(new Set([...(u.sections || []), ...bulkSections]));
        return api.saveUser({ ...u, sections: newSections });
      });
      await Promise.all(promises);
      setSelectedUserIds([]);
      setBulkSections([]);
      loadData();
      alert(`Successfully synchronized ${selectedUserIds.length} identities.`);
    } catch (err) {
      console.error(err);
      alert("Mass synchronization failure.");
    } finally {
      setIsBulkUpdating(false);
    }
  };

  const handleBulkDeleteSelected = async () => {
    if (selectedUserIds.length === 0) return;
    if (!window.confirm(`Are you sure you want to permanently delete the ${selectedUserIds.length} selected student registry profiles? This action cannot be undone.`)) {
      return;
    }
    setIsBulkUpdating(true);
    let successCount = 0;
    let failedCount = 0;
    try {
      for (const uid of selectedUserIds) {
        const targetUser = users.find(u => u.uid === uid);
        if (targetUser) {
          const emailLower = targetUser.email.trim().toLowerCase();
          if (emailLower === "7syedmudassarali@gmail.com" || emailLower === "syed.mudassaralishah13@gmail.com") {
            failedCount++;
            continue;
          }

          try {
            if (!isOwner) {
              const remainingAdmins = (targetUser.allowedAdminUids || []).filter(aid => aid !== user.uid);
              if (remainingAdmins.length > 0) {
                await api.saveUser({
                  ...targetUser,
                  allowedAdminUids: remainingAdmins
                });
                successCount++;
                continue;
              }
            }
            
            await api.deleteUser(uid);
            successCount++;
          } catch (err) {
            console.error(`Failed to delete user with UID ${uid}:`, err);
            failedCount++;
          }
        } else {
          failedCount++;
        }
      }
      setSelectedUserIds([]);
      await loadData();
      if (failedCount === 0) {
        alert(`Successfully deleted all ${successCount} student profiles from the university registry.`);
      } else {
        alert(`Bulk student delete finished. Successfully Deleted: ${successCount}. Failed/Skipped: ${failedCount}.`);
      }
    } catch (err) {
      console.error(err);
      alert("Mass deletion failure occurred during orchestration.");
    } finally {
      setIsBulkUpdating(false);
    }
  };

  const toggleUserSelection = (uid: string) => {
    setSelectedUserIds(prev => 
      prev.includes(uid) ? prev.filter(id => id !== uid) : [...prev, uid]
    );
  };

  const selectAllFiltered = () => {
    const studentIds = filteredUsers
      .filter(u => u.role === 'student')
      .map(u => u.uid);
    
    if (studentIds.every(id => selectedUserIds.includes(id))) {
      setSelectedUserIds(prev => prev.filter(id => !studentIds.includes(id)));
    } else {
      setSelectedUserIds(prev => Array.from(new Set([...prev, ...studentIds])));
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-8 pb-20">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 bg-slate-900 p-8 rounded-[2rem] border border-slate-800 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-600/5 blur-3xl -mr-32 -mt-32 rounded-full"></div>
        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-2">
            <div className="bg-indigo-600/10 p-2 rounded-lg border border-indigo-500/20">
              <ShieldCheck className="w-5 h-5 text-indigo-400" />
            </div>
            <h2 className="text-[10px] font-bold uppercase tracking-[0.3em] text-slate-500">Administration Control</h2>
          </div>
          <h1 className="text-4xl font-bold text-slate-100 tracking-tight">University Management</h1>
          <p className="text-slate-400 text-sm mt-2 max-w-lg leading-relaxed">Orchestrate academic infrastructure: Manage sections, delegate professor authority, and maintain student records.</p>
        </div>

        <div className="flex items-center gap-6 relative z-10">
          <div className="text-right">
            <p className="text-2xl font-bold text-slate-100 font-mono">{managedUsers.length}</p>
            <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">Total Accounts</p>
          </div>
          <div className="w-px h-10 bg-slate-800"></div>
          <div className="text-right">
             <p className="text-2xl font-bold text-slate-100 font-mono">{managedUsers.filter(u => u.role === 'student').length}</p>
             <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">Students</p>
          </div>
          <div className="w-px h-10 bg-slate-800"></div>
          <div className="text-right">
             <p className="text-2xl font-bold text-slate-100 font-mono">{managedUsers.filter(u => u.role === 'professor').length}</p>
             <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">Professors</p>
          </div>
          {isOwner && (
            <>
              <div className="w-px h-10 bg-slate-800"></div>
              <div className="text-right">
                 <p className="text-2xl font-bold text-slate-100 font-mono">{managedUsers.filter(u => u.role === 'admin').length}</p>
                 <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">Admins</p>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Database Connection Diagnostics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Google Firestore Diagnostic Banner */}
        <div className={`p-6 rounded-[2rem] border relative overflow-hidden shadow-xl ${
          dbStatus.firestore.status === "connected" 
            ? "bg-emerald-950/10 border-emerald-500/20" 
            : "bg-amber-950/10 border-amber-500/20"
        }`}>
          <div className="flex flex-col gap-4 h-full justify-between relative z-10 w-full">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <span className={`w-2.5 h-2.5 rounded-full ${
                  dbStatus.firestore.status === "connected" 
                    ? "bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.5)]" 
                    : "bg-amber-500 animate-pulse shadow-[0_0_8px_rgba(245,158,11,0.5)]"
                }`} />
                <h3 className="text-xs font-bold tracking-wider uppercase text-slate-200">
                  Firestore Status: <span className={dbStatus.firestore.status === "connected" ? "text-emerald-400" : "text-amber-400"}>
                    {dbStatus.firestore.status === "connected" ? "CONNECTED & SYNCED" : "OFFLINE / ERROR"}
                  </span>
                </h3>
              </div>

              {dbStatus.firestore.status === "connected" ? (
                <p className="text-slate-300 text-sm leading-relaxed">
                  Excellent! The portal is fully connected to your remote Google Firestore database. All sections, quiz metadata, user profiles, and active student submissions are synchronizing securely in the cloud.
                </p>
              ) : (
                <div className="space-y-4">
                  <p className="text-slate-300 text-sm leading-relaxed">
                    Firestore failed to fetch the required test connection endpoint. Kindly check your network connectivity, and confirm that your rules config matches your security targets.
                  </p>
                  
                  {dbStatus.firestore.error && (
                    <div className="p-4 bg-slate-950/80 rounded-2xl border border-slate-800 font-mono text-xs text-rose-400 max-h-32 overflow-y-auto">
                      <p className="font-bold text-rose-300 mb-1">Live Error Output:</p>
                      {dbStatus.firestore.error}
                    </div>
                  )}
                </div>
              )}
            </div>
            
            <div className="px-5 py-3 bg-slate-950/50 rounded-2xl border border-slate-800 text-center uppercase tracking-widest font-mono text-[10px] text-slate-400 w-full mt-2">
              <div className="text-slate-500 text-[8px] font-bold mb-1">ACTIVE REGISTRY STORAGE</div>
              <div className="font-bold text-xs text-emerald-400">
                Google Firestore
              </div>
            </div>
          </div>
        </div>

        {/* Cloudflare D1 SQL Database Diagnostic Banner */}
        <div className={`p-6 rounded-[2rem] border relative overflow-hidden shadow-xl ${
          dbStatus.d1.status === "connected" 
            ? "bg-indigo-950/10 border-indigo-500/20" 
            : dbStatus.d1.status === "none" || dbStatus.d1.activeDatabase === "sqlite"
              ? "bg-slate-900 border-slate-800"
              : "bg-amber-950/10 border-amber-500/20"
        }`}>
          <div className="flex flex-col gap-4 h-full justify-between relative z-10 w-full">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <span className={`w-2.5 h-2.5 rounded-full ${
                  dbStatus.d1.status === "connected" 
                    ? "bg-indigo-400 animate-pulse shadow-[0_0_8px_rgba(129,140,248,0.5)]" 
                    : dbStatus.d1.status === "none" || dbStatus.d1.activeDatabase === "sqlite"
                      ? "bg-sky-500 animate-pulse shadow-[0_0_8px_rgba(14,165,233,0.5)]"
                      : "bg-amber-500 animate-pulse shadow-[0_0_8px_rgba(245,158,11,0.5)]"
                }`} />
                <h3 className="text-xs font-bold tracking-wider uppercase text-slate-200">
                  Cloudflare D1 Status: <span className={
                    dbStatus.d1.status === "connected" 
                      ? "text-indigo-400" 
                      : dbStatus.d1.status === "none" || dbStatus.d1.activeDatabase === "sqlite"
                        ? "text-sky-400" 
                        : "text-amber-400"
                  }>
                    {dbStatus.d1.status === "connected" 
                      ? "CONNECTED (D1 ENGINE)" 
                      : dbStatus.d1.status === "none" || dbStatus.d1.activeDatabase === "sqlite"
                        ? "SQLITE LOCAL FALLBACK" 
                        : "D1 ERROR / NETWORK ISSUE"}
                  </span>
                </h3>
              </div>

              {dbStatus.d1.status === "connected" ? (
                <p className="text-slate-300 text-sm leading-relaxed">
                  Perfect! The portal is successfully connected to your Cloudflare D1 SQL database instance. All transactions, audits, and grades are being dual-written to both Firestore and D1 in real-time.
                </p>
              ) : dbStatus.d1.status === "none" || dbStatus.d1.activeDatabase === "sqlite" ? (
                <p className="text-slate-300 text-sm leading-relaxed">
                  No Cloudflare D1 credentials detected. The server is operating on local SQLite. Fill in your <code className="text-sky-300 bg-sky-950/40 px-1 py-0.5 rounded font-mono text-xs">CLOUDFLARE_API_TOKEN</code> and account info in <code className="text-sky-300 bg-sky-950/40 px-1 py-0.5 rounded font-mono text-xs">.env</code> to activate Cloudflare D1.
                </p>
              ) : (
                <div className="space-y-4">
                  <p className="text-slate-300 text-sm leading-relaxed">
                    Cloudflare D1 HTTP connection failed. Verify that your API Token has D1 read/write permissions, and verify your Cloudflare Database ID is correct.
                  </p>
                  
                  {dbStatus.d1.error && (
                    <div className="p-4 bg-slate-950/80 rounded-2xl border border-slate-800 font-mono text-xs text-amber-400 max-h-32 overflow-y-auto">
                      <p className="font-bold text-amber-300 mb-1">D1 Integration Status:</p>
                      {dbStatus.d1.error}
                    </div>
                  )}
                </div>
              )}
            </div>
            
            <div className="px-5 py-3 bg-slate-950/50 rounded-2xl border border-slate-800 text-center uppercase tracking-widest font-mono text-[10px] text-slate-400 w-full mt-2">
              <div className="text-slate-500 text-[8px] font-bold mb-1">ACTIVE SQL TRANSACTION ENGINE</div>
              <div className={`font-bold text-xs ${dbStatus.d1.status === "connected" ? "text-indigo-400" : "text-sky-400"}`}>
                {dbStatus.d1.status === "connected" ? "Cloudflare D1" : "SQLite Local"}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Section Management */}
      {!isOwner && (
        <div className="bg-slate-900 p-8 rounded-[2rem] border border-slate-800 shadow-xl overflow-hidden relative">
          <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-600/5 blur-2xl -mr-16 -mt-16 rounded-full"></div>
          <div className="flex items-center justify-between mb-8 relative z-10">
            <div className="flex items-center gap-3">
              <div className="bg-indigo-600/10 p-2 rounded-lg border border-indigo-500/20">
                <Tag className="w-5 h-5 text-indigo-400" />
              </div>
              <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-slate-100">Academic Sections Manager</h2>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-10 relative z-10">
            {!isOwner && (
              <div className="md:col-span-1">
                <h3 className="text-slate-300 text-xs font-bold uppercase tracking-widest mb-4">Create New Section</h3>
                <form onSubmit={createSection} className="space-y-4">
                  <input
                    type="text"
                    placeholder="e.g. CS-2024-A"
                    value={newSectionName}
                    onChange={e => setNewSectionName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl py-4 px-5 text-sm text-slate-100 outline-none focus:border-indigo-500 transition-all font-medium"
                  />
                  <button 
                    type="submit"
                    disabled={isCreatingSection}
                    className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-4 rounded-xl transition-all shadow-lg shadow-indigo-600/20 text-xs uppercase tracking-widest flex items-center justify-center gap-2 border border-indigo-500/30"
                  >
                    {isCreatingSection ? <Loader2 className="w-4 h-4 animate-spin" /> : "Create Section"}
                  </button>
                  {sectionError && (
                    <p className="text-red-400 text-[10px] uppercase font-bold tracking-widest text-center mt-2">{sectionError}</p>
                  )}
                </form>
              </div>
            )}

            <div className={isOwner ? "md:col-span-3" : "md:col-span-2"}>
              <h3 className="text-slate-300 text-xs font-bold uppercase tracking-widest mb-4">Established Sections ({sections.length})</h3>
              <div className="flex flex-wrap gap-3">
                {sections.map(sec => (
                  <div key={sec.id} className="bg-slate-950 border border-slate-800 py-2.5 pl-5 pr-2 rounded-xl flex items-center gap-4 group hover:border-slate-700 transition-all shadow-sm">
                    <span className="text-xs font-mono font-bold text-slate-300 uppercase tracking-tighter">{sec.name}</span>
                    <button 
                      onClick={() => deleteSectionRecord(sec.id)}
                      className={`p-2 transition-all rounded-lg flex items-center gap-2 ${
                        sectionToDelete === sec.id 
                          ? 'bg-red-500/10 text-red-400 px-3 border border-red-500/20' 
                          : 'text-slate-600 hover:text-red-400 hover:bg-red-500/5'
                      }`}
                    >
                      {sectionToDelete === sec.id ? <span className="text-[10px] font-black uppercase">Confirm?</span> : <Trash2 className="w-4 h-4" />}
                    </button>
                  </div>
                ))}
                {sections.length === 0 && (
                  <div className="w-full py-8 bg-slate-950/50 rounded-xl border border-dashed border-slate-800 text-center">
                    <p className="text-sm text-slate-600 italic">No academic sections created yet.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* User Registration Section */}
      <div className="bg-slate-900 p-8 rounded-[2rem] border border-slate-800 shadow-xl">
        <div className="flex items-center gap-3 mb-8">
          <div className="bg-indigo-600/10 p-2 rounded-lg border border-indigo-500/20">
            <UserPlus className="w-5 h-5 text-indigo-400" />
          </div>
          <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-slate-100">Identity Enrollment</h2>
        </div>

        <form onSubmit={handleCreateUser} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2 block">Display Name</label>
            <input
              type="text"
              required
              value={newName}
              onChange={e => setNewName(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3.5 text-slate-100 outline-none focus:border-indigo-500 transition-all font-medium text-sm"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2 block">Email Address</label>
            <input
              type="email"
              required
              value={newUserEmail}
              onChange={e => setNewUserEmail(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3.5 text-slate-100 outline-none focus:border-indigo-500 transition-all font-medium text-sm"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2 block">Access Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={newUserPass}
              onChange={e => setNewUserPass(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3.5 text-slate-100 outline-none focus:border-indigo-500 transition-all font-mono text-sm"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2 block">Account Role</label>
            <div className="flex gap-2">
              <select
                value={newUserRole}
                onChange={e => setNewUserRole(e.target.value as UserRole)}
                className="flex-grow bg-slate-950 border border-slate-800 rounded-xl px-4 py-3.5 text-slate-100 outline-none focus:border-indigo-500 transition-all font-bold text-[10px] uppercase tracking-widest appearance-none"
              >
                {isOwner ? (
                  <option value="admin">Administrator</option>
                ) : (
                  <>
                    <option value="student">Student</option>
                    <option value="professor">Professor</option>
                  </>
                )}
              </select>
              <button
                type="submit"
                disabled={isAddingUser}
                className="bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl px-6 py-3.5 transition-all shadow-lg shadow-indigo-600/20 border border-indigo-500/30"
              >
                {isAddingUser ? <Loader2 className="w-5 h-5 animate-spin" /> : <Plus className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </form>

        {formError && (
          <div className="mt-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex items-center gap-3 text-red-400 text-[10px] font-bold uppercase tracking-widest">
            <AlertTriangle className="w-4 h-4" />
            {formError}
          </div>
        )}

        {/* Bulk Operations Section */}
        {!isOwner && (
          <div className="mt-10 pt-8 border-t border-slate-800">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              
              {/* Enrollment Column */}
              <div className="bg-slate-950/20 p-6 rounded-2xl border border-slate-800/10 flex flex-col justify-between gap-6 hover:border-slate-800/30 transition-all">
                <div>
                  <h3 className="text-slate-100 font-bold mb-1 flex items-center gap-2 text-sm uppercase tracking-wider">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                    Bulk Student Enrollment
                  </h3>
                  <p className="text-slate-500 text-xs leading-relaxed mt-1">Automate massive identity registration using Excel protocol.</p>
                </div>
                
                <div className="flex flex-wrap items-center gap-4">
                  <button
                    onClick={downloadTemplate}
                    type="button"
                    className="flex-grow border border-slate-700 hover:border-slate-605 text-slate-400 hover:text-slate-200 px-6 py-3 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all flex items-center justify-center gap-2 font-mono"
                  >
                    Download Template
                  </button>
                  
                  <div className="relative flex-grow">
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleBulkUpload}
                      accept=".xlsx, .xls, .csv"
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isBulkUploadingFile}
                      className="w-full bg-slate-800 hover:bg-slate-755 text-indigo-400 border border-slate-700 px-6 py-3 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all flex items-center justify-center gap-3 disabled:opacity-50 font-mono shadow-sm"
                    >
                      {isBulkUploadingFile ? (
                         <>
                           <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
                           Syncing {bulkUploadProgress.current}/{bulkUploadProgress.total}
                         </>
                      ) : (
                        <>
                          <Plus className="w-4 h-4" />
                          Upload Data File
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {bulkUploadError && (
                  <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-[10px] font-bold uppercase tracking-widest text-center mt-2">
                    {bulkUploadError}
                  </div>
                )}
              </div>

              {/* Deletion / Delete Column */}
              <div className="bg-slate-950/20 p-6 rounded-2xl border border-slate-800/10 flex flex-col justify-between gap-6 hover:border-slate-800/30 transition-all">
                <div>
                  <h3 className="text-rose-400 font-bold mb-1 flex items-center gap-2 text-sm uppercase tracking-wider">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse"></span>
                    Bulk Student Delete
                  </h3>
                  <p className="text-slate-500 text-xs leading-relaxed mt-1">Permanently delete multiple student registry profiles using Excel list of emails.</p>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <button
                    onClick={downloadDeleteTemplate}
                    type="button"
                    className="flex-grow border border-slate-700 hover:border-slate-605 text-slate-400 hover:text-slate-200 px-6 py-3 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all flex items-center justify-center gap-2 font-mono"
                  >
                    Download Template
                  </button>

                  <div className="relative flex-grow">
                    <input
                      type="file"
                      ref={bulkDeleteFileInputRef}
                      onChange={handleBulkDelete}
                      accept=".xlsx, .xls, .csv"
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => bulkDeleteFileInputRef.current?.click()}
                      disabled={isBulkDeletingFile}
                      className="w-full bg-slate-800/30 hover:bg-slate-800 text-rose-400 border border-rose-950/20 hover:border-rose-900 px-6 py-3 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all flex items-center justify-center gap-3 disabled:opacity-50 font-mono shadow-sm"
                    >
                      {isBulkDeletingFile ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-rose-400" />
                          Purging {bulkDeleteProgress.current}/{bulkDeleteProgress.total}
                        </>
                      ) : (
                        <>
                          <Trash2 className="w-4 h-4 text-rose-400" />
                          Upload Deletion File
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {bulkDeleteError && (
                  <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-[10px] font-bold uppercase tracking-widest text-center mt-2">
                    {bulkDeleteError}
                  </div>
                )}
              </div>

            </div>
          </div>
        )}
      </div>

      {/* Filters Bar */}
      <div className="space-y-4">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex-grow relative group">
            <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-600 group-focus-within:text-indigo-400 transition-colors" />
            <input
              type="text"
              placeholder="Search by name or email (e.g. 2025SAI)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-2xl py-4 pl-14 pr-6 text-slate-100 placeholder:text-slate-700 focus:outline-none focus:border-indigo-500/50 transition-all text-sm font-medium shadow-sm"
            />
          </div>
          <div className="flex gap-2 bg-slate-900 p-1 rounded-2xl border border-slate-800 shadow-sm">
            {(isOwner ? ["all", "admin"] as const : ["all", "student", "professor"] as const).map(role => (
              <button
                key={role}
                onClick={() => setRoleFilter(role)}
                className={`px-6 py-3 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all ${
                  roleFilter === role 
                    ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20 border border-indigo-500/30' 
                    : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                {role === "all" ? "All Accounts" : `${role}s`}
              </button>
            ))}
          </div>
        </div>

        {/* Bulk Action Bar */}
        <AnimatePresence>
          {selectedUserIds.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="bg-indigo-600 p-6 rounded-3xl flex flex-col md:flex-row items-center justify-between gap-6 shadow-2xl shadow-indigo-600/20 border border-indigo-500/30"
            >
              <div className="flex items-center gap-4">
                <div className="bg-white/20 p-3 rounded-xl">
                  <CheckCircle2 className="w-5 h-5 text-white" />
                </div>
                <div className="flex flex-col">
                  <span className="text-white font-bold uppercase tracking-[0.1em] text-xs">
                    {selectedUserIds.length} Identities Selected
                  </span>
                  <p className="text-indigo-200 text-[10px] font-medium opacity-80 uppercase tracking-widest">Protocol Batch Ready</p>
                </div>
              </div>

              <div className="flex items-center gap-4 w-full md:w-auto">
                <div className="flex flex-wrap gap-2 group">
                   {sections.map(s => {
                     const isSelected = bulkSections.includes(s.id);
                     return (
                       <button
                         key={s.id}
                         onClick={() => setBulkSections(prev => 
                           isSelected ? prev.filter(x => x !== s.id) : [...prev, s.id]
                         )}
                         className={`px-4 py-2 rounded-xl text-[9px] font-bold uppercase tracking-widest transition-all border font-mono ${
                           isSelected 
                             ? 'bg-white text-indigo-600 border-white shadow-xl translate-y-[-2px]' 
                             : 'bg-indigo-700/50 text-indigo-200 border-indigo-500/30 hover:bg-indigo-700 hover:text-white'
                         }`}
                       >
                         {s.name}
                       </button>
                     )
                   })}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={handleBulkAssign}
                    disabled={isBulkUpdating || bulkSections.length === 0}
                    className="bg-white text-indigo-600 hover:bg-indigo-50 px-8 py-3 rounded-xl text-[10px] font-black uppercase tracking-[0.1em] transition-all disabled:opacity-50 flex items-center gap-2 shadow-xl border border-white/20"
                  >
                    {isBulkUpdating ? <Loader2 className="w-4 h-4 animate-spin" /> : "Sync Identities"}
                  </button>
                  <button
                    onClick={handleBulkDeleteSelected}
                    disabled={isBulkUpdating}
                    className="bg-rose-100/10 border border-rose-500/30 hover:border-rose-400 hover:bg-rose-600 text-rose-400 hover:text-white px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-[0.1em] transition-all disabled:opacity-50 flex items-center gap-2 shadow-xl font-mono"
                  >
                    {isBulkUpdating ? <Loader2 className="w-4 h-4 animate-spin text-rose-400" /> : "Delete Selected"}
                  </button>
                  <button
                    onClick={() => setSelectedUserIds([])}
                    className="bg-indigo-700/50 hover:bg-indigo-700 text-white p-3 rounded-xl transition-all border border-indigo-500/30"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {filteredUsers.length > 0 && (
          <div className="flex justify-between items-center px-6">
             <button 
               onClick={selectAllFiltered}
               className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500 hover:text-indigo-400 transition-colors flex items-center gap-3 font-mono"
             >
               <div className={`w-5 h-5 rounded-md border flex items-center justify-center transition-all ${filteredUsers.every(u => u.role !== 'student' || selectedUserIds.includes(u.uid)) ? 'bg-indigo-600 border-indigo-500' : 'bg-slate-900 border-slate-700'}`}>
                 {filteredUsers.every(u => u.role !== 'student' || selectedUserIds.includes(u.uid)) && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
               </div>
               Bulk Select Students
             </button>
             <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-600 font-mono">
               System Index: {filteredUsers.length} Nodes Loaded
             </p>
          </div>
        )}
      </div>

      {/* Users Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <AnimatePresence>
          {filteredUsers.map((u) => (
            <motion.div
              key={u.uid}
              layout
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-slate-900 rounded-[2rem] border border-slate-800 p-8 flex flex-col gap-8 group hover:border-slate-700 transition-all shadow-lg hover:shadow-indigo-500/5 relative overflow-hidden"
            >
              <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-600/5 blur-3xl -mr-16 -mt-16 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"></div>
              
              <div className="flex items-start justify-between relative z-10">
                <div className="flex gap-6">
                  {u.role === 'student' && (
                    <div className="pt-2">
                       <button
                        onClick={() => toggleUserSelection(u.uid)}
                        className={`w-6 h-6 rounded-lg border flex items-center justify-center transition-all ${selectedUserIds.includes(u.uid) ? 'bg-indigo-600 border-indigo-500 shadow-lg shadow-indigo-600/20' : 'bg-slate-950 border-slate-800 group-hover:border-slate-600 scale-105'}`}
                      >
                        {selectedUserIds.includes(u.uid) && <CheckCircle2 className="w-4 h-4 text-white" />}
                      </button>
                    </div>
                  )}
                  <div className={`w-16 h-16 rounded-2xl flex items-center justify-center bg-slate-950 border border-slate-800 shadow-inner group-hover:border-indigo-500/30 transition-colors`}>
                    {u.role === 'student' ? <GraduationCap className="text-slate-400 group-hover:text-indigo-400 transition-colors shrink-0" size={32} /> : u.role === 'professor' ? <Briefcase className="text-slate-400 group-hover:text-indigo-400 transition-colors shrink-0" size={32} /> : <ShieldCheck className="text-slate-400 group-hover:text-indigo-400 transition-colors shrink-0" size={32} />}
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-slate-100 group-hover:text-white mb-1 transition-colors">{u.displayName}</h3>
                    <p className="text-xs text-slate-500 font-mono italic mb-3 opacity-80">{u.email}</p>
                    <div className="flex gap-2">
                       <span className={`text-[9px] font-black uppercase tracking-[0.2em] px-3 py-1 rounded-full border border-indigo-500/20 bg-indigo-500/5 text-indigo-400`}>
                         Role: {u.role}
                       </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="h-px bg-slate-800 relative z-10"></div>

              {/* Role-specific tools */}
              <div className="space-y-6 relative z-10">
                {u.role === "student" && (
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-4 block">Student Enrolled Sections</label>
                     <div className="flex flex-wrap gap-2">
                        {sections.map(s => {
                          const isSelected = u.sections?.includes(s.id);
                          return (
                            <button
                              key={s.id}
                              onClick={() => toggleStudentSection(u.uid, s.id, isSelected)}
                              className={`px-4 py-2 rounded-xl text-[9px] font-bold uppercase tracking-widest transition-all flex items-center gap-2 border font-mono ${
                                isSelected 
                                 ? 'bg-indigo-600/10 text-indigo-400 border-indigo-500/30' 
                                 : 'bg-slate-950 text-slate-500 border-slate-800 hover:border-slate-600'
                              }`}
                            >
                              {isSelected ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                              {s.name}
                            </button>
                          )
                        })}
                        {sections.length === 0 && (
                          <p className="text-[10px] text-slate-600 italic">No sections available to assign.</p>
                        )}
                     </div>
                  </div>
                )}

                {u.role === "professor" && (
                  <div className="space-y-4">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Professor Authority - Managed Sections</label>
                     <div className="flex flex-wrap gap-2 min-h-8">
                       {u.assignedSections?.map(secId => {
                         const sec = sections.find(s => s.id === secId);
                         if (!sec) return null;
                         return (
                           <span key={secId} className="bg-indigo-600/10 text-indigo-400 border border-indigo-500/30 text-[10px] font-bold uppercase tracking-widest py-2 pl-4 pr-3 rounded-xl flex items-center gap-3 font-mono">
                             {sec.name}
                             <button 
                               onClick={() => removeAssignedSection(u.uid, secId)}
                               className="hover:text-red-400 transition-colors"
                             >
                               <X className="w-3.5 h-3.5" />
                             </button>
                           </span>
                         );
                       })}
                       {(!u.assignedSections || u.assignedSections.length === 0 || !u.assignedSections.some(id => sections.some(s => s.id === id))) && (
                         <div className="w-full py-4 bg-slate-950/50 rounded-xl border border-dashed border-slate-800 text-center">
                           <p className="text-[10px] text-slate-600 italic">No active authority delegated.</p>
                         </div>
                       )}
                    </div>
                    <form 
                      onSubmit={(e) => {
                        e.preventDefault();
                        const target = e.target as any;
                        addAssignedSection(u.uid, target.section.value);
                        target.section.value = "";
                      }}
                      className="flex gap-2"
                    >
                      <select
                        name="section"
                        className="flex-grow bg-slate-950 border border-slate-800 rounded-xl py-4 px-5 text-xs text-slate-300 outline-none focus:border-indigo-500/50 font-bold uppercase tracking-widest appearance-none"
                      >
                        <option value="">Grant Access to Section...</option>
                        {sections.filter(s => !u.assignedSections?.includes(s.id)).map(sec => (
                          <option key={sec.id} value={sec.id}>{sec.name}</option>
                        ))}
                      </select>
                      <button 
                         type="submit"
                         className="p-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition-all shadow-lg shadow-indigo-600/20 border border-indigo-500/30"
                      >
                        <Plus className="w-5 h-5 font-bold" />
                      </button>
                    </form>
                  </div>
                )}

                {u.role === "admin" && (
                   <div className="p-6 bg-slate-950 rounded-2xl border border-slate-800 flex items-center justify-center">
                     <p className="text-[10px] text-slate-500 italic font-mono uppercase tracking-widest">Root administrative access level. Identity non-modifiable.</p>
                   </div>
                )}

                <div className="flex justify-end pt-4">
                   <button
                     onClick={() => deleteUserRecord(u.uid, u.email)}
                     className={`flex items-center gap-2 px-6 py-3 rounded-2xl text-[9px] font-bold uppercase tracking-[0.2em] transition-all border font-mono ${
                       userDeleteConfirm === u.uid 
                         ? 'bg-red-500 text-white border-red-400 shadow-lg shadow-red-500/20 active:scale-95' 
                         : 'text-slate-600 hover:text-red-400 hover:bg-red-500/5 hover:border-red-500/20 border-slate-800'
                     }`}
                   >
                     {userDeleteConfirm === u.uid ? "Confirm Delete" : "Delete Record"}
                     <Trash2 className="w-4 h-4" />
                   </button>
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}