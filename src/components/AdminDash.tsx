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
  UserMinus,
  Loader2,
  AlertTriangle,
  Database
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

  // Database Connection Diagnostic State (Google Firestore & Cloudflare D1 SQL)
  const [dbStatus, setDbStatus] = useState<{
    firestore: {
      status: "connected" | "error" | "checking";
      error: string | null;
    };
    cloudflareD1: {
      status: "connected" | "error" | "checking";
      error: string | null;
    };
  }>({
    firestore: { status: "checking", error: null },
    cloudflareD1: { status: "checking", error: null }
  });

  const loadData = async (forceRefresh: boolean = false) => {
    try {
      if (users.length === 0) setLoading(true);
      const [uList, sList] = await Promise.all([
        api.getUsers(forceRefresh),
        api.getSections(forceRefresh)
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

      // Verify connection to Cloudflare D1 SQL Failover Database
      let cfStatus: "connected" | "error" = "connected";
      let cfError: string | null = null;
      try {
        const res = await fetch("/api/health");
        if (res.ok) {
          const hData = await res.json();
          if (hData.database?.cloudflare_d1 === "online") {
            cfStatus = "connected";
          } else {
            cfStatus = "error";
            cfError = hData.database?.cloudflare_d1 || "Cloudflare D1 is offline";
          }
        } else {
          cfStatus = "error";
          cfError = `HTTP ${res.status}`;
        }
      } catch (error: any) {
        cfStatus = "error";
        cfError = error?.message || String(error);
      }

      setDbStatus({
        firestore: { status: fsStatus, error: fsError },
        cloudflareD1: { status: cfStatus, error: cfError }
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
      loadData(true);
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
      loadData(true);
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
      loadData(true);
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
          loadData(true);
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
          loadData(true);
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
          loadData(true);
          return;
        }
      }

      await api.deleteUser(uid);
      setUserDeleteConfirm(null);
      loadData(true);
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
        
      setUsers(prev => prev.map(item => item.uid === uid ? { ...item, sections: newSections } : item));
      await api.saveUser({ ...u, sections: newSections });
    } catch (err) {
      console.error(err);
    }
  };

  const addAssignedSection = async (uid: string, sectionId: string) => {
    if (!sectionId) return;
    try {
      const u = users.find(x => x.uid === uid);
      if (!u) return;
      
      const newAssigned = [...(u.assignedSections || []), sectionId];
      setUsers(prev => prev.map(item => item.uid === uid ? { ...item, assignedSections: newAssigned } : item));
      await api.saveUser({ 
        ...u, 
        assignedSections: newAssigned
      });
    } catch (err) {
      console.error(err);
    }
  };

  const removeAssignedSection = async (uid: string, sectionId: string) => {
    try {
      const u = users.find(x => x.uid === uid);
      if (!u) return;
      
      const newAssigned = (u.assignedSections || []).filter(s => s !== sectionId);
      setUsers(prev => prev.map(item => item.uid === uid ? { ...item, assignedSections: newAssigned } : item));
      await api.saveUser({ 
        ...u, 
        assignedSections: newAssigned
      });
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
    const matchesRole = roleFilter === "all" || u.role === roleFilter;
    if (!matchesRole) return false;

    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;

    // Search by email or name
    const matchesEmail = (u.email || "").toLowerCase().includes(q);
    const matchesName = (u.displayName || "").toLowerCase().includes(q);

    // Search by section (e.g., cs-2021, CS 2021, section name or ID)
    const userSectionIds = [
      ...(u.sections || []),
      ...(u.assignedSections || [])
    ];

    const cleanQ = q.replace(/[\s-_]/g, "");

    const matchesSection = userSectionIds.some(secVal => {
      if (!secVal) return false;
      const lowerVal = secVal.toLowerCase();
      if (lowerVal.includes(q)) return true;
      if (cleanQ && lowerVal.replace(/[\s-_]/g, "").includes(cleanQ)) return true;

      // Check section object by ID or name
      const matchedSection = sections.find(s => s.id === secVal || s.name.toLowerCase() === lowerVal);
      if (matchedSection) {
        const lowerName = matchedSection.name.toLowerCase();
        const lowerId = matchedSection.id.toLowerCase();
        if (lowerName.includes(q) || lowerId.includes(q)) return true;
        if (cleanQ && (lowerName.replace(/[\s-_]/g, "").includes(cleanQ) || lowerId.replace(/[\s-_]/g, "").includes(cleanQ))) return true;
      }
      return false;
    });

    return matchesEmail || matchesName || matchesSection;
  });

  const handleBulkAssign = async () => {
    if (bulkSections.length === 0 || selectedUserIds.length === 0) return;
    setIsBulkUpdating(true);
    try {
      const promises = selectedUserIds.map(uid => {
        const u = users.find(x => x.uid === uid);
        if (!u) return Promise.resolve();
        if (u.role === "professor") {
          const newAssigned = Array.from(new Set([...(u.assignedSections || []), ...bulkSections]));
          return api.saveUser({ ...u, assignedSections: newAssigned });
        } else {
          const newSections = Array.from(new Set([...(u.sections || []), ...bulkSections]));
          return api.saveUser({ ...u, sections: newSections });
        }
      });
      await Promise.all(promises);
      setSelectedUserIds([]);
      setBulkSections([]);
      loadData(true);
      alert(`Successfully assigned section(s) to ${selectedUserIds.length} account(s).`);
    } catch (err) {
      console.error(err);
      alert("Mass assignment failure.");
    } finally {
      setIsBulkUpdating(false);
    }
  };

  const handleBulkUnassign = async () => {
    if (bulkSections.length === 0 || selectedUserIds.length === 0) return;
    setIsBulkUpdating(true);
    try {
      // Build set of section IDs and names to remove
      const unassignSet = new Set(bulkSections);
      bulkSections.forEach(secId => {
        const secObj = sections.find(s => s.id === secId);
        if (secObj) unassignSet.add(secObj.name);
      });

      const promises = selectedUserIds.map(uid => {
        const u = users.find(x => x.uid === uid);
        if (!u) return Promise.resolve();
        if (u.role === "professor") {
          const currentAssigned = u.assignedSections || [];
          const newAssigned = currentAssigned.filter(s => !unassignSet.has(s));
          return api.saveUser({ ...u, assignedSections: newAssigned });
        } else {
          const currentSections = u.sections || [];
          const newSections = currentSections.filter(s => !unassignSet.has(s));
          return api.saveUser({ ...u, sections: newSections });
        }
      });
      await Promise.all(promises);
      setSelectedUserIds([]);
      setBulkSections([]);
      loadData(true);
      alert(`Successfully unassigned section(s) from ${selectedUserIds.length} account(s).`);
    } catch (err) {
      console.error(err);
      alert("Mass unassignment failure.");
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
      await loadData(true);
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
    <div className="max-w-7xl mx-auto space-y-4 sm:space-y-6 md:space-y-8 pb-16 md:pb-20">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 md:gap-6 bg-slate-900 p-5 sm:p-6 md:p-8 rounded-2xl md:rounded-[2rem] border border-slate-800 shadow-xl md:shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-600/5 blur-3xl -mr-32 -mt-32 rounded-full"></div>
        <div className="relative z-10">
          <div className="flex items-center gap-2.5 sm:gap-3 mb-2">
            <div className="bg-indigo-600/10 p-1.5 sm:p-2 rounded-lg border border-indigo-500/20">
              <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-400" />
            </div>
            <h2 className="text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.25em] sm:tracking-[0.3em] text-slate-500">Administration Control</h2>
          </div>
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-slate-100 tracking-tight leading-tight">University Management</h1>
          <p className="text-slate-400 text-xs sm:text-sm mt-1.5 sm:mt-2 max-w-lg leading-relaxed">Orchestrate academic infrastructure: Manage sections, delegate professor authority, and maintain student records.</p>
        </div>
      </div>

      {/* Database Connection Diagnostics */}
      <div className={`p-5 sm:p-6 md:p-8 rounded-2xl md:rounded-[2rem] border relative overflow-hidden shadow-xl ${
        dbStatus.firestore.status === "connected" && dbStatus.cloudflareD1.status === "connected"
          ? "bg-emerald-950/10 border-emerald-500/20" 
          : "bg-amber-950/10 border-amber-500/20"
      }`}>
        <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/5 blur-3xl -mr-32 -mt-32 rounded-full"></div>
        <div className="flex flex-col gap-4 sm:gap-6 relative z-10 w-full">
          <div>
            <div className="flex items-center gap-2 mb-1.5 sm:mb-2">
              <Database className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-400" />
              <h2 className="text-xs sm:text-sm font-bold uppercase tracking-[0.15em] sm:tracking-[0.2em] text-slate-100">Database Orchestration System</h2>
            </div>
            <p className="text-slate-400 text-xs leading-relaxed">
              UET Portal features real-time cloud sync powered by Google Firestore and automated failover resiliency using Cloudflare D1 SQL.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
            {/* Google Firestore Status Block */}
            <div className="bg-slate-950/40 border border-slate-800/60 p-4 sm:p-5 rounded-xl sm:rounded-2xl space-y-2.5 sm:space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Primary Storage</span>
                <span className={`px-2 py-0.5 text-[9px] font-bold uppercase rounded-full flex items-center gap-1.5 ${
                  dbStatus.firestore.status === "connected" 
                    ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" 
                    : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${dbStatus.firestore.status === "connected" ? "bg-emerald-400 animate-pulse" : "bg-rose-400"}`} />
                  {dbStatus.firestore.status === "connected" ? "Connected" : "Offline"}
                </span>
              </div>
              <h3 className="text-sm font-bold text-slate-200">Google Firestore</h3>
              <p className="text-slate-400 text-xs leading-relaxed">
                {dbStatus.firestore.status === "connected" 
                  ? "Fully connected to Firestore. Synchronizing accounts, sections, assessments, and metrics in real-time."
                  : "Firestore is unreachable. System operations are running in high-availability offline/local synchronization mode."}
              </p>
              {dbStatus.firestore.error && (
                <div className="p-3 bg-rose-950/20 rounded-xl border border-rose-500/10 font-mono text-[10px] text-rose-400 max-h-24 overflow-y-auto">
                  {dbStatus.firestore.error}
                </div>
              )}
            </div>

            {/* Cloudflare D1 SQL Status Block */}
            <div className="bg-slate-950/40 border border-slate-800/60 p-4 sm:p-5 rounded-xl sm:rounded-2xl space-y-2.5 sm:space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Failover Database</span>
                <span className={`px-2 py-0.5 text-[9px] font-bold uppercase rounded-full flex items-center gap-1.5 ${
                  dbStatus.cloudflareD1.status === "connected" 
                    ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" 
                    : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${dbStatus.cloudflareD1.status === "connected" ? "bg-emerald-400 animate-pulse" : "bg-rose-400"}`} />
                  {dbStatus.cloudflareD1.status === "connected" ? "Connected" : "Offline"}
                </span>
              </div>
              <h3 className="text-sm font-bold text-slate-200">Cloudflare D1 SQL</h3>
              <p className="text-slate-400 text-xs leading-relaxed">
                {dbStatus.cloudflareD1.status === "connected" 
                  ? "Cloudflare D1 SQL database is active and synced. Ready to automatically handle reads/writes if Firestore quotas are exceeded."
                  : "D1 database query proxy is currently offline. Failover backup engine is unavailable."}
              </p>
              {dbStatus.cloudflareD1.error && (
                <div className="p-3 bg-rose-950/20 rounded-xl border border-rose-500/10 font-mono text-[10px] text-rose-400 max-h-24 overflow-y-auto">
                  {dbStatus.cloudflareD1.error}
                </div>
              )}
            </div>
          </div>

          <div className="px-4 sm:px-5 py-2.5 sm:py-3 bg-slate-950/50 rounded-xl sm:rounded-2xl border border-slate-800 text-center uppercase tracking-widest font-mono text-[9px] sm:text-[10px] text-slate-400 w-full mt-1 sm:mt-2">
            <div className="text-slate-500 text-[8px] font-bold mb-0.5 sm:mb-1">ACTIVE REGISTRY STORAGE</div>
            <div className="font-bold text-[11px] sm:text-xs text-amber-400 break-words">
              Google Firestore <span className="text-slate-500 text-[10px] mx-1 sm:mx-2">⇄</span> Cloudflare D1 SQL Failover
            </div>
          </div>
        </div>
      </div>

      {/* Section Management */}
      {!isOwner && (
        <div className="bg-slate-900 p-5 sm:p-6 md:p-8 rounded-2xl md:rounded-[2rem] border border-slate-800 shadow-xl overflow-hidden relative">
          <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-600/5 blur-2xl -mr-16 -mt-16 rounded-full"></div>
          <div className="flex items-center justify-between mb-5 sm:mb-8 relative z-10">
            <div className="flex items-center gap-2.5 sm:gap-3">
              <div className="bg-indigo-600/10 p-1.5 sm:p-2 rounded-lg border border-indigo-500/20">
                <Tag className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-400" />
              </div>
              <h2 className="text-xs sm:text-sm font-bold uppercase tracking-[0.15em] sm:tracking-[0.2em] text-slate-100">Academic Sections Manager</h2>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-10 relative z-10">
            {!isOwner && (
              <div className="md:col-span-1">
                <h3 className="text-slate-300 text-xs font-bold uppercase tracking-widest mb-3 sm:mb-4">Create New Section</h3>
                <form onSubmit={createSection} className="space-y-3.5 sm:space-y-4">
                  <input
                    type="text"
                    placeholder="e.g. CS-2024-A"
                    value={newSectionName}
                    onChange={e => setNewSectionName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl py-3.5 sm:py-4 px-4 sm:px-5 text-sm text-slate-100 outline-none focus:border-indigo-500 transition-all font-medium"
                  />
                  <button 
                    type="submit"
                    disabled={isCreatingSection}
                    className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3.5 sm:py-4 rounded-xl transition-all shadow-lg shadow-indigo-600/20 text-xs uppercase tracking-widest flex items-center justify-center gap-2 border border-indigo-500/30"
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
              <h3 className="text-slate-300 text-xs font-bold uppercase tracking-widest mb-3 sm:mb-4">Established Sections ({sections.length})</h3>
              <div className="flex flex-wrap gap-2.5 sm:gap-3">
                {sections.map(sec => (
                  <div key={sec.id} className="bg-slate-950 border border-slate-800 py-2 sm:py-2.5 pl-4 sm:pl-5 pr-2 rounded-xl flex items-center gap-3 sm:gap-4 group hover:border-slate-700 transition-all shadow-sm">
                    <span className="text-xs font-mono font-bold text-slate-300 uppercase tracking-tighter">{sec.name}</span>
                    <button 
                      onClick={() => deleteSectionRecord(sec.id)}
                      className={`p-1.5 sm:p-2 transition-all rounded-lg flex items-center gap-2 ${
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
      <div className="bg-slate-900 p-5 sm:p-6 md:p-8 rounded-2xl md:rounded-[2rem] border border-slate-800 shadow-xl">
        <div className="flex items-center gap-2.5 sm:gap-3 mb-5 sm:mb-8">
          <div className="bg-indigo-600/10 p-1.5 sm:p-2 rounded-lg border border-indigo-500/20">
            <UserPlus className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-400" />
          </div>
          <h2 className="text-xs sm:text-sm font-bold uppercase tracking-[0.15em] sm:tracking-[0.2em] text-slate-100">Identity Enrollment</h2>
        </div>

        <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 sm:mb-2 block">Display Name</label>
            <input
              type="text"
              required
              value={newName}
              onChange={e => setNewName(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 sm:px-4 py-3 sm:py-3.5 text-slate-100 outline-none focus:border-indigo-500 transition-all font-medium text-sm"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 sm:mb-2 block">Email Address</label>
            <input
              type="email"
              required
              value={newUserEmail}
              onChange={e => setNewUserEmail(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 sm:px-4 py-3 sm:py-3.5 text-slate-100 outline-none focus:border-indigo-500 transition-all font-medium text-sm"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 sm:mb-2 block">Access Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={newUserPass}
              onChange={e => setNewUserPass(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 sm:px-4 py-3 sm:py-3.5 text-slate-100 outline-none focus:border-indigo-500 transition-all font-mono text-sm"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 sm:mb-2 block">Account Role</label>
            <div className="flex gap-2">
              <select
                value={newUserRole}
                onChange={e => setNewUserRole(e.target.value as UserRole)}
                className="flex-grow bg-slate-950 border border-slate-800 rounded-xl px-3.5 sm:px-4 py-3 sm:py-3.5 text-slate-100 outline-none focus:border-indigo-500 transition-all font-bold text-[10px] uppercase tracking-widest appearance-none"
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
                className="bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl px-4 sm:px-6 py-3 sm:py-3.5 transition-all shadow-lg shadow-indigo-600/20 border border-indigo-500/30 shrink-0"
              >
                {isAddingUser ? <Loader2 className="w-5 h-5 animate-spin" /> : <Plus className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </form>

        {formError && (
          <div className="mt-4 sm:mt-6 p-3 sm:p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex items-center gap-3 text-red-400 text-[10px] font-bold uppercase tracking-widest">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {/* Bulk Operations Section */}
        {!isOwner && (
          <div className="mt-6 sm:mt-10 pt-6 sm:pt-8 border-t border-slate-800">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-8">
              
              {/* Enrollment Column */}
              <div className="bg-slate-950/20 p-4 sm:p-6 rounded-xl sm:rounded-2xl border border-slate-800/10 flex flex-col justify-between gap-4 sm:gap-6 hover:border-slate-800/30 transition-all">
                <div>
                  <h3 className="text-slate-100 font-bold mb-1 flex items-center gap-2 text-sm uppercase tracking-wider">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                    Bulk Student Enrollment
                  </h3>
                  <p className="text-slate-500 text-xs leading-relaxed mt-1">Automate massive identity registration using Excel protocol.</p>
                </div>
                
                <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                  <button
                    onClick={downloadTemplate}
                    type="button"
                    className="flex-grow border border-slate-700 hover:border-slate-605 text-slate-400 hover:text-slate-200 px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all flex items-center justify-center gap-2 font-mono"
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
                      className="w-full bg-slate-800 hover:bg-slate-755 text-indigo-400 border border-slate-700 px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all flex items-center justify-center gap-2 sm:gap-3 disabled:opacity-50 font-mono shadow-sm"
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
                  <div className="p-3 sm:p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-[10px] font-bold uppercase tracking-widest text-center mt-2">
                    {bulkUploadError}
                  </div>
                )}
              </div>

              {/* Deletion / Delete Column */}
              <div className="bg-slate-950/20 p-4 sm:p-6 rounded-xl sm:rounded-2xl border border-slate-800/10 flex flex-col justify-between gap-4 sm:gap-6 hover:border-slate-800/30 transition-all">
                <div>
                  <h3 className="text-rose-400 font-bold mb-1 flex items-center gap-2 text-sm uppercase tracking-wider">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse"></span>
                    Bulk Student Delete
                  </h3>
                  <p className="text-slate-500 text-xs leading-relaxed mt-1">Permanently delete multiple student registry profiles using Excel list of emails.</p>
                </div>

                <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                  <button
                    onClick={downloadDeleteTemplate}
                    type="button"
                    className="flex-grow border border-rose-500/30 hover:border-rose-500/60 text-rose-400 hover:text-rose-300 px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all flex items-center justify-center gap-2 font-mono"
                  >
                    Delete Template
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
                      className="w-full bg-rose-950/30 hover:bg-rose-900/40 text-rose-400 border border-rose-500/30 px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all flex items-center justify-center gap-2 sm:gap-3 disabled:opacity-50 font-mono shadow-sm"
                    >
                      {isBulkDeletingFile ? (
                         <>
                           <Loader2 className="w-4 h-4 animate-spin text-rose-400" />
                           Deleting {bulkDeleteProgress.current}/{bulkDeleteProgress.total}
                         </>
                      ) : (
                        <>
                          <Trash2 className="w-4 h-4" />
                          Upload Deletion File
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {bulkDeleteError && (
                  <div className="p-3 sm:p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-[10px] font-bold uppercase tracking-widest text-center mt-2">
                    {bulkDeleteError}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Filters Bar */}
      <div className="space-y-3 sm:space-y-4">
        <div className="flex flex-col md:flex-row gap-3 sm:gap-4">
          <div className="flex-grow relative group">
            <Search className="absolute left-4 sm:left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-600 group-focus-within:text-indigo-400 transition-colors" />
            <input
              id="admin-user-search-input"
              type="text"
              placeholder="Search by name, email, or section (e.g. CS-2021, 2025SAI)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl sm:rounded-2xl py-3.5 sm:py-4 pl-11 sm:pl-14 pr-10 sm:pr-12 text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500/50 transition-all text-xs sm:text-sm font-medium shadow-sm"
            />
            {searchQuery && (
              <button
                type="button"
                id="clear-admin-search-btn"
                onClick={() => setSearchQuery("")}
                className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-200 transition-colors rounded-lg hover:bg-slate-800 cursor-pointer"
                title="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <div className="flex overflow-x-auto no-scrollbar gap-1.5 sm:gap-2 bg-slate-900 p-1 rounded-xl sm:rounded-2xl border border-slate-800 shadow-sm w-full md:w-auto">
            {(isOwner ? ["all", "admin"] as const : ["all", "student", "professor"] as const).map(role => (
              <button
                key={role}
                onClick={() => setRoleFilter(role)}
                className={`px-3.5 sm:px-6 py-2.5 sm:py-3 rounded-lg sm:rounded-xl text-[9px] sm:text-[10px] font-bold uppercase tracking-widest transition-all whitespace-nowrap flex-1 md:flex-initial text-center ${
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
              id="admin-bulk-actions-panel"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="bg-indigo-600 p-6 rounded-3xl flex flex-col xl:flex-row items-start xl:items-center justify-between gap-6 shadow-2xl shadow-indigo-600/20 border border-indigo-500/30"
            >
              <div className="flex items-center gap-4 shrink-0">
                <div className="bg-white/20 p-3 rounded-xl">
                  <CheckCircle2 className="w-5 h-5 text-white" />
                </div>
                <div className="flex flex-col">
                  <span className="text-white font-bold uppercase tracking-[0.1em] text-xs">
                    {selectedUserIds.length} Student{selectedUserIds.length > 1 ? "s" : ""} Selected
                  </span>
                  <p className="text-indigo-200 text-[10px] font-medium opacity-80 uppercase tracking-widest">
                    Select sections below to assign or unassign
                  </p>
                </div>
              </div>

              <div className="flex flex-col lg:flex-row items-start lg:items-center gap-4 w-full xl:w-auto">
                <div className="flex flex-wrap gap-2 items-center">
                   <span className="text-[10px] font-bold text-indigo-200 uppercase tracking-widest font-mono mr-1">
                     Sections:
                   </span>
                   {sections.map(s => {
                     const isSelected = bulkSections.includes(s.id);
                     return (
                       <button
                         key={s.id}
                         onClick={() => setBulkSections(prev => 
                           isSelected ? prev.filter(x => x !== s.id) : [...prev, s.id]
                         )}
                         className={`px-3 py-1.5 rounded-xl text-[9px] font-bold uppercase tracking-widest transition-all border font-mono flex items-center gap-1.5 cursor-pointer ${
                           isSelected 
                             ? 'bg-white text-indigo-600 border-white shadow-xl translate-y-[-1px]' 
                             : 'bg-indigo-700/50 text-indigo-200 border-indigo-500/30 hover:bg-indigo-700 hover:text-white'
                         }`}
                       >
                         {isSelected && <CheckCircle2 className="w-3 h-3 text-indigo-600" />}
                         {s.name}
                       </button>
                     )
                   })}
                   {sections.length === 0 && (
                     <span className="text-[10px] text-indigo-200/70 italic">No sections created yet</span>
                   )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    id="bulk-assign-sections-btn"
                    onClick={handleBulkAssign}
                    disabled={isBulkUpdating || bulkSections.length === 0}
                    className="bg-white text-indigo-600 hover:bg-indigo-50 px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-[0.1em] transition-all disabled:opacity-40 flex items-center gap-2 shadow-xl border border-white/20 cursor-pointer disabled:cursor-not-allowed"
                    title={bulkSections.length === 0 ? "Select at least one section" : `Assign ${bulkSections.length} section(s)`}
                  >
                    {isBulkUpdating ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
                    Assign {bulkSections.length > 0 ? `(${bulkSections.length})` : ""}
                  </button>

                  <button
                    id="bulk-unassign-sections-btn"
                    onClick={handleBulkUnassign}
                    disabled={isBulkUpdating || bulkSections.length === 0}
                    className="bg-amber-400 hover:bg-amber-300 text-slate-950 px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-[0.1em] transition-all disabled:opacity-40 flex items-center gap-2 shadow-xl border border-amber-300/40 cursor-pointer disabled:cursor-not-allowed font-sans"
                    title={bulkSections.length === 0 ? "Select at least one section to remove" : `Unassign ${bulkSections.length} section(s) from selected students`}
                  >
                    {isBulkUpdating ? <Loader2 className="w-4 h-4 animate-spin text-slate-900" /> : <UserMinus className="w-3.5 h-3.5" />}
                    Unassign {bulkSections.length > 0 ? `(${bulkSections.length})` : ""}
                  </button>

                  <button
                    id="bulk-delete-selected-btn"
                    onClick={handleBulkDeleteSelected}
                    disabled={isBulkUpdating}
                    className="bg-rose-100/10 border border-rose-500/30 hover:border-rose-400 hover:bg-rose-600 text-rose-300 hover:text-white px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-[0.1em] transition-all disabled:opacity-40 flex items-center gap-2 shadow-xl font-mono cursor-pointer"
                  >
                    {isBulkUpdating ? <Loader2 className="w-4 h-4 animate-spin text-rose-400" /> : <Trash2 className="w-3.5 h-3.5" />}
                    Delete
                  </button>
                  <button
                    id="bulk-deselect-users-btn"
                    onClick={() => {
                      setSelectedUserIds([]);
                      setBulkSections([]);
                    }}
                    className="bg-indigo-700/50 hover:bg-indigo-700 text-white p-2.5 rounded-xl transition-all border border-indigo-500/30 cursor-pointer"
                    title="Cancel selection"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {filteredUsers.length > 0 ? (
          <div className="flex flex-wrap justify-between items-center gap-3 px-6">
             <button 
               onClick={selectAllFiltered}
               className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500 hover:text-indigo-400 transition-colors flex items-center gap-3 font-mono"
             >
               <div className={`w-5 h-5 rounded-md border flex items-center justify-center transition-all ${filteredUsers.every(u => u.role !== 'student' || selectedUserIds.includes(u.uid)) ? 'bg-indigo-600 border-indigo-500' : 'bg-slate-900 border-slate-700'}`}>
                 {filteredUsers.every(u => u.role !== 'student' || selectedUserIds.includes(u.uid)) && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
               </div>
               Bulk Select Students
             </button>
             <div className="flex items-center gap-3">
               {searchQuery && (
                 <span className="text-[10px] font-bold text-indigo-400 bg-indigo-500/10 border border-indigo-500/30 px-3 py-1 rounded-full font-mono">
                   Section / Keyword Filter: &quot;{searchQuery}&quot;
                 </span>
               )}
               <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-600 font-mono">
                 System Index: {filteredUsers.length} Nodes Loaded
               </p>
             </div>
          </div>
        ) : null}
      </div>

      {/* Users Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {filteredUsers.length === 0 && (
          <div className="col-span-full py-16 text-center bg-slate-900/40 border border-dashed border-slate-800 rounded-3xl p-8">
            <Users className="w-12 h-12 text-slate-700 mx-auto mb-4" />
            <h4 className="text-base font-semibold text-slate-300">No accounts matched your search</h4>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              {searchQuery ? `No enrolled students or accounts found for "${searchQuery}". You can search by section name (e.g. CS-2021), email, or student name.` : "No accounts match the selected role filter."}
            </p>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="mt-4 px-4 py-2 bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 rounded-xl text-xs font-semibold hover:bg-indigo-600/30 transition-colors cursor-pointer"
              >
                Clear Search Filter
              </button>
            )}
          </div>
        )}
        <AnimatePresence>
          {filteredUsers.map((u) => (
            <motion.div
              key={u.uid}
              layout
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-slate-900 rounded-2xl md:rounded-[2rem] border border-slate-800 p-5 sm:p-6 md:p-8 flex flex-col gap-5 sm:gap-6 md:gap-8 group hover:border-slate-700 transition-all shadow-lg hover:shadow-indigo-500/5 relative overflow-hidden"
            >
              <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-600/5 blur-3xl -mr-16 -mt-16 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"></div>
              
              <div className="flex items-start justify-between relative z-10">
                <div className="flex gap-3.5 sm:gap-6 min-w-0">
                  {u.role === 'student' && (
                    <div className="pt-1.5 sm:pt-2 shrink-0">
                       <button
                        onClick={() => toggleUserSelection(u.uid)}
                        className={`w-5 h-5 sm:w-6 sm:h-6 rounded-lg border flex items-center justify-center transition-all ${selectedUserIds.includes(u.uid) ? 'bg-indigo-600 border-indigo-500 shadow-lg shadow-indigo-600/20' : 'bg-slate-950 border-slate-800 group-hover:border-slate-600 scale-105'}`}
                      >
                        {selectedUserIds.includes(u.uid) && <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white" />}
                      </button>
                    </div>
                  )}
                  <div className={`w-12 h-12 sm:w-16 sm:h-16 rounded-xl sm:rounded-2xl flex items-center justify-center bg-slate-950 border border-slate-800 shadow-inner group-hover:border-indigo-500/30 transition-colors shrink-0`}>
                    {u.role === 'student' ? <GraduationCap className="text-slate-400 group-hover:text-indigo-400 transition-colors shrink-0 w-6 h-6 sm:w-8 sm:h-8" /> : u.role === 'professor' ? <Briefcase className="text-slate-400 group-hover:text-indigo-400 transition-colors shrink-0 w-6 h-6 sm:w-8 sm:h-8" /> : <ShieldCheck className="text-slate-400 group-hover:text-indigo-400 transition-colors shrink-0 w-6 h-6 sm:w-8 sm:h-8" />}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-xl font-bold text-slate-100 group-hover:text-white mb-0.5 sm:mb-1 transition-colors truncate">{u.displayName}</h3>
                    <p className="text-[11px] sm:text-xs text-slate-500 font-mono italic mb-2 sm:mb-3 opacity-80 break-all">{u.email}</p>
                    <div className="flex gap-2">
                       <span className={`text-[8px] sm:text-[9px] font-black uppercase tracking-[0.15em] sm:tracking-[0.2em] px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full border border-indigo-500/20 bg-indigo-500/5 text-indigo-400`}>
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