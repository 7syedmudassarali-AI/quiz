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
  Database,
  FolderOpen,
  ArrowLeft,
  Edit3,
  BookOpen,
  ChevronRight,
  Mail,
  Layers,
  Sparkles
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import RoleApplicationsModal from "./RoleApplicationsModal";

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
  const [isApplicationsModalOpen, setIsApplicationsModalOpen] = useState(false);

  // Section Blocks & Opened Section Workspace State
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"sections" | "all">("sections");
  const [sectionFilterQuery, setSectionFilterQuery] = useState("");

  // Edit Section Name State
  const [editingSection, setEditingSection] = useState<Section | null>(null);
  const [editSectionNameValue, setEditSectionNameValue] = useState("");
  const [isUpdatingSectionName, setIsUpdatingSectionName] = useState(false);
  const [editSectionError, setEditSectionError] = useState<string | null>(null);

  // Edit Student Modal State
  const [editingStudent, setEditingStudent] = useState<UserProfile | null>(null);
  const [editStudentName, setEditStudentName] = useState("");
  const [editStudentSections, setEditStudentSections] = useState<string[]>([]);
  const [isSavingStudent, setIsSavingStudent] = useState(false);

  // Quick Add Student directly inside an opened section block
  const [isQuickAddingStudent, setIsQuickAddingStudent] = useState(false);
  const [quickStudentName, setQuickStudentName] = useState("");
  const [quickStudentEmail, setQuickStudentEmail] = useState("");
  const [quickStudentPass, setQuickStudentPass] = useState("");
  const [quickAddError, setQuickAddError] = useState<string | null>(null);
  const [isSubmittingQuickStudent, setIsSubmittingQuickStudent] = useState(false);

  // Assign Section Modal State (For Unassigned Students)
  const [isAssigningSectionModalOpen, setIsAssigningSectionModalOpen] = useState(false);
  const [assignTargetStudent, setAssignTargetStudent] = useState<UserProfile | null>(null);
  const [selectedSectionToAssign, setSelectedSectionToAssign] = useState("");
  const [isAssigningInProgress, setIsAssigningInProgress] = useState(false);

  // New User Form State
  const [isAddingUser, setIsAddingUser] = useState(false);
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserPass, setNewUserPass] = useState("");
  const [newName, setNewName] = useState("");
  const [newUserRole, setNewUserRole] = useState<UserRole>("student");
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
        role: existingProfile?.role || newUserRole,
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
                return true;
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
      // Super admin manages ALL accounts across the university: students, professors, and administrators
      return true;
    } else {
      // Standard admin manages students and professors (cannot manage other admins)
      if (u.role === "admin") return false;
      const isDirect = (u.allowedAdminUids || []).includes(user.uid);
      const isUnassigned = u.role === "student" && (!u.sections || u.sections.length === 0);
      const isInAdminSection = (u.sections || u.assignedSections || []).some(s => 
        sections.some(sec => sec.id === s || sec.name.trim().toLowerCase() === s.trim().toLowerCase())
      );
      return isDirect || isUnassigned || isInAdminSection;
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

  const getStudentsForSection = (secId: string, secName?: string) => {
    const targetId = secId.trim().toLowerCase();
    const targetName = (secName || "").trim().toLowerCase();
    return managedUsers.filter(u => 
      u.role === "student" && (u.sections || []).some(s => {
        const sLower = s.trim().toLowerCase();
        return sLower === targetId || (targetName && sLower === targetName);
      })
    );
  };

  const getProfessorsForSection = (secId: string, secName?: string) => {
    const targetId = secId.trim().toLowerCase();
    const targetName = (secName || "").trim().toLowerCase();
    return users.filter(u => 
      u.role === "professor" && (u.assignedSections || []).some(s => {
        const sLower = s.trim().toLowerCase();
        return sLower === targetId || (targetName && sLower === targetName);
      })
    );
  };

  const getUnassignedStudents = () => {
    return managedUsers.filter(u => 
      u.role === "student" && (!u.sections || u.sections.length === 0)
    );
  };

  const removeStudentFromSection = async (uid: string, sectionId: string) => {
    const u = users.find(x => x.uid === uid);
    if (!u) return;
    const sec = sections.find(s => s.id === sectionId);
    const secNameLower = sec ? sec.name.trim().toLowerCase() : "";
    const newSections = (u.sections || []).filter(s => {
      const sLower = s.trim().toLowerCase();
      return s !== sectionId && sLower !== sectionId.toLowerCase() && sLower !== secNameLower;
    });
    setUsers(prev => prev.map(item => item.uid === uid ? { ...item, sections: newSections } : item));
    try {
      await api.saveUser({ ...u, sections: newSections });
    } catch (err) {
      console.error("Failed to remove student from section:", err);
      loadData(true);
    }
  };

  const handleOpenEditStudent = (student: UserProfile) => {
    setEditingStudent(student);
    setEditStudentName(student.displayName || "");
    setEditStudentSections(student.sections || []);
  };

  const handleSaveEditStudent = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;
    setIsSavingStudent(true);
    try {
      const updated: UserProfile = {
        ...editingStudent,
        displayName: editStudentName.trim() || editingStudent.displayName,
        sections: editStudentSections
      };
      await api.saveUser(updated);
      setUsers(prev => prev.map(u => u.uid === editingStudent.uid ? updated : u));
      setEditingStudent(null);
      alert("Student details updated successfully.");
    } catch (err) {
      console.error("Failed to update student:", err);
      alert("Failed to update student profile.");
    } finally {
      setIsSavingStudent(false);
    }
  };

  const handleQuickAddStudent = async (e: FormEvent, sectionId: string) => {
    e.preventDefault();
    if (!quickStudentEmail || !quickStudentPass || !quickStudentName) return;
    setQuickAddError(null);

    if (!quickStudentEmail.toLowerCase().endsWith("@student.uet.edu.pk")) {
      setQuickAddError("Student email must use @student.uet.edu.pk");
      return;
    }

    setIsSubmittingQuickStudent(true);
    const emailLower = quickStudentEmail.trim().toLowerCase();

    try {
      const secondaryAuth = getSecondaryAuth();
      let uid = "";
      const existingProfile = users.find(u => u.email.trim().toLowerCase() === emailLower);

      try {
        const userCredential = await createUserWithEmailAndPassword(secondaryAuth, emailLower, quickStudentPass.trim());
        uid = userCredential.user.uid;
        await secondaryAuth.signOut();
      } catch (authErr: any) {
        if (authErr.code === "auth/email-already-in-use") {
          uid = existingProfile?.uid || `id_${emailLower.replace(/[^a-zA-Z0-9]/g, '_')}`;
        } else {
          throw authErr;
        }
      }

      const currentAllowedAdmins = existingProfile?.allowedAdminUids || [];
      const updatedAllowedAdmins = isOwner ? currentAllowedAdmins : Array.from(new Set([...currentAllowedAdmins, user.uid]));
      const currentSections = existingProfile?.sections || [];
      const newSections = Array.from(new Set([...currentSections, sectionId]));

      const profile: UserProfile = {
        ...(existingProfile || {}),
        uid,
        email: emailLower,
        displayName: quickStudentName.trim(),
        photoURL: existingProfile?.photoURL || "",
        role: "student",
        sections: newSections,
        allowedAdminUids: updatedAllowedAdmins,
        createdAt: existingProfile?.createdAt || Date.now()
      };

      await api.saveUser(profile);
      setQuickStudentEmail("");
      setQuickStudentPass("");
      setQuickStudentName("");
      setIsQuickAddingStudent(false);
      await loadData(true);
      alert(`Student successfully enrolled into section!`);
    } catch (err: any) {
      console.error(err);
      setQuickAddError(err?.message || "Failed to enroll student.");
    } finally {
      setIsSubmittingQuickStudent(false);
    }
  };

  const handleOpenEditSection = (sec: Section) => {
    setEditingSection(sec);
    setEditSectionNameValue(sec.name);
    setEditSectionError(null);
  };

  const handleSaveSectionName = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (!editingSection) return;
    const trimmed = editSectionNameValue.trim();
    if (!trimmed) {
      setEditSectionError("Section name cannot be empty.");
      return;
    }
    const oldName = editingSection.name.trim();
    if (trimmed === oldName) {
      setEditingSection(null);
      return;
    }
    // Check if another section already uses this name
    if (sections.some(s => s.id !== editingSection.id && s.name.trim().toLowerCase() === trimmed.toLowerCase())) {
      setEditSectionError("Another section already exists with this name.");
      return;
    }

    setIsUpdatingSectionName(true);
    setEditSectionError(null);
    try {
      const updatedSection: Section = {
        ...editingSection,
        name: trimmed
      };

      // 1. Save updated section in database
      await api.saveSection(updatedSection);

      // 2. Cascade rename across all users who have oldName in sections or assignedSections
      const affectedUsers = users.filter(u => 
        (u.sections && u.sections.includes(oldName)) || 
        (u.assignedSections && u.assignedSections.includes(oldName))
      );

      for (const u of affectedUsers) {
        try {
          const newSecs = (u.sections || []).map(s => s === oldName ? trimmed : s);
          const newAssigned = (u.assignedSections || []).map(s => s === oldName ? trimmed : s);
          await api.saveUser({
            ...u,
            sections: newSecs,
            assignedSections: newAssigned
          });
        } catch (err) {
          console.error(`Failed to update student section reference for ${u.email}:`, err);
        }
      }

      // 3. Update local state
      setSections(prev => prev.map(s => s.id === editingSection.id ? updatedSection : s));
      if (affectedUsers.length > 0) {
        setUsers(prev => prev.map(u => {
          if (!affectedUsers.some(au => au.uid === u.uid)) return u;
          return {
            ...u,
            sections: (u.sections || []).map(s => s === oldName ? trimmed : s),
            assignedSections: (u.assignedSections || []).map(s => s === oldName ? trimmed : s)
          };
        }));
      }

      setEditingSection(null);
      await loadData(true);
    } catch (err: any) {
      console.error("Failed to rename section:", err);
      setEditSectionError(err?.message || "Failed to update section name.");
    } finally {
      setIsUpdatingSectionName(false);
    }
  };

  const handleAssignSectionToStudents = async () => {
    if (!selectedSectionToAssign) {
      alert("Please select an academic section to assign.");
      return;
    }
    const secObj = sections.find(s => s.id === selectedSectionToAssign || s.name === selectedSectionToAssign);
    const secName = secObj ? secObj.name : selectedSectionToAssign;

    const targetUids = assignTargetStudent 
      ? [assignTargetStudent.uid] 
      : selectedUserIds.length > 0 
      ? selectedUserIds 
      : getUnassignedStudents().map(s => s.uid);

    if (targetUids.length === 0) {
      alert("No students available to assign.");
      return;
    }

    setIsAssigningInProgress(true);
    try {
      for (const uid of targetUids) {
        const u = users.find(x => x.uid === uid);
        if (!u) continue;
        const currentSections = u.sections || [];
        const newSections = Array.from(new Set([...currentSections, selectedSectionToAssign]));
        const currentAdmins = u.allowedAdminUids || [];
        const updatedAdmins = isOwner ? currentAdmins : Array.from(new Set([...currentAdmins, user.uid]));
        await api.saveUser({
          ...u,
          sections: newSections,
          allowedAdminUids: updatedAdmins
        });
      }

      setUsers(prev => prev.map(u => {
        if (!targetUids.includes(u.uid)) return u;
        const currentSections = u.sections || [];
        const currentAdmins = u.allowedAdminUids || [];
        const updatedAdmins = isOwner ? currentAdmins : Array.from(new Set([...currentAdmins, user.uid]));
        return {
          ...u,
          sections: Array.from(new Set([...currentSections, selectedSectionToAssign])),
          allowedAdminUids: updatedAdmins
        };
      }));

      alert(`Successfully assigned ${targetUids.length} student(s) to section ${secName}!`);
      setIsAssigningSectionModalOpen(false);
      setAssignTargetStudent(null);
      setSelectedSectionToAssign("");
      setSelectedUserIds([]);
      await loadData(true);
    } catch (err: any) {
      console.error("Failed to assign section:", err);
      alert(err?.message || "Failed to assign section.");
    } finally {
      setIsAssigningInProgress(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4 sm:space-y-6 md:space-y-8 pb-16 md:pb-20">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 md:gap-6 bg-slate-900 p-5 sm:p-6 md:p-8 rounded-2xl md:rounded-[2rem] border border-slate-800 shadow-xl md:shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 blur-3xl -mr-32 -mt-32 rounded-full"></div>
        <div className="relative z-10">
          <div className="flex items-center gap-2.5 sm:gap-3 mb-2">
            <div className="bg-white/10 p-1.5 sm:p-2 rounded-lg border border-white/20">
              <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </div>
            <h2 className="text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.25em] sm:tracking-[0.3em] text-slate-400">Administration Control</h2>
          </div>
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-slate-100 tracking-tight leading-tight">University Management</h1>
          <p className="text-slate-400 text-xs sm:text-sm mt-1.5 sm:mt-2 max-w-lg leading-relaxed">Orchestrate academic infrastructure: Manage sections, delegate professor authority, and maintain student records.</p>
        </div>
        <div className="relative z-10 shrink-0">
          <button
            type="button"
            onClick={() => setIsApplicationsModalOpen(true)}
            className="bg-white text-black hover:bg-neutral-200 px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all shadow-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            <Users className="w-4 h-4 text-black shrink-0" />
            <span>Role Applications</span>
          </button>
        </div>
      </div>

      {/* Database Connection Diagnostics */}
      <div className="p-5 sm:p-6 md:p-8 rounded-2xl md:rounded-[2rem] border border-slate-800 bg-slate-900 relative overflow-hidden shadow-xl">
        <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 blur-3xl -mr-32 -mt-32 rounded-full"></div>
        <div className="flex flex-col gap-4 sm:gap-6 relative z-10 w-full">
          <div>
            <div className="flex items-center gap-2 mb-1.5 sm:mb-2">
              <Database className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
              <h2 className="text-xs sm:text-sm font-bold uppercase tracking-[0.15em] sm:tracking-[0.2em] text-slate-100">Database Orchestration System</h2>
            </div>
            <p className="text-slate-400 text-xs leading-relaxed">
              UET Portal features real-time cloud sync powered by Google Firestore and automated failover resiliency using Cloudflare D1 SQL.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
            {/* Google Firestore Status Block */}
            <div className="bg-slate-950/60 border border-slate-800 p-4 sm:p-5 rounded-xl sm:rounded-2xl space-y-2.5 sm:space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Primary Storage</span>
                <span className="px-2 py-0.5 text-[9px] font-bold uppercase rounded-full flex items-center gap-1.5 bg-white/10 text-white border border-white/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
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
                <div className="p-3 bg-slate-900 rounded-xl border border-slate-700 font-mono text-[10px] text-slate-300 max-h-24 overflow-y-auto">
                  {dbStatus.firestore.error}
                </div>
              )}
            </div>

            {/* Cloudflare D1 SQL Status Block */}
            <div className="bg-slate-950/60 border border-slate-800 p-4 sm:p-5 rounded-xl sm:rounded-2xl space-y-2.5 sm:space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Failover Database</span>
                <span className="px-2 py-0.5 text-[9px] font-bold uppercase rounded-full flex items-center gap-1.5 bg-white/10 text-white border border-white/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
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
                <div className="p-3 bg-slate-900 rounded-xl border border-slate-700 font-mono text-[10px] text-slate-300 max-h-24 overflow-y-auto">
                  {dbStatus.cloudflareD1.error}
                </div>
              )}
            </div>
          </div>

          <div className="px-4 sm:px-5 py-2.5 sm:py-3 bg-slate-950/60 rounded-xl sm:rounded-2xl border border-slate-800 text-center uppercase tracking-widest font-mono text-[9px] sm:text-[10px] text-slate-400 w-full mt-1 sm:mt-2">
            <div className="text-slate-500 text-[8px] font-bold mb-0.5 sm:mb-1">ACTIVE REGISTRY STORAGE</div>
            <div className="font-bold text-[11px] sm:text-xs text-white break-words">
              Google Firestore <span className="text-slate-500 text-[10px] mx-1 sm:mx-2">⇄</span> Cloudflare D1 SQL Failover
            </div>
          </div>
        </div>
      </div>

      {/* Section Management */}
      <div className="bg-slate-900 p-5 sm:p-6 md:p-8 rounded-2xl md:rounded-[2rem] border border-slate-800 shadow-xl overflow-hidden relative">
        <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 blur-2xl -mr-16 -mt-16 rounded-full"></div>
        <div className="flex items-center justify-between mb-5 sm:mb-8 relative z-10">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="bg-white/10 p-1.5 sm:p-2 rounded-lg border border-white/20">
              <Tag className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </div>
            <h2 className="text-xs sm:text-sm font-bold uppercase tracking-[0.15em] sm:tracking-[0.2em] text-slate-100">Academic Sections Manager</h2>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-10 relative z-10">
          <div className="md:col-span-1">
            <h3 className="text-slate-300 text-xs font-bold uppercase tracking-widest mb-3 sm:mb-4">Create New Section</h3>
            <form onSubmit={createSection} className="space-y-3.5 sm:space-y-4">
              <input
                type="text"
                placeholder="e.g. CS-2024-A"
                value={newSectionName}
                onChange={e => setNewSectionName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl py-3.5 sm:py-4 px-4 sm:px-5 text-sm text-slate-100 outline-none focus:border-white transition-all font-medium"
              />
              <button 
                type="submit"
                disabled={isCreatingSection}
                className="w-full bg-white hover:bg-neutral-200 text-black font-bold py-3.5 sm:py-4 rounded-xl transition-all shadow-lg text-xs uppercase tracking-widest flex items-center justify-center gap-2 border border-white cursor-pointer"
              >
                {isCreatingSection ? <Loader2 className="w-4 h-4 animate-spin text-black" /> : "Create Section"}
              </button>
              {sectionError && (
                <p className="text-red-400 text-[10px] uppercase font-bold tracking-widest text-center mt-2">{sectionError}</p>
              )}
            </form>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-slate-300 text-xs font-bold uppercase tracking-widest mb-3 sm:mb-4">Established Sections ({sections.length})</h3>
            <div className="flex flex-wrap gap-2.5 sm:gap-3">
              {sections.map(sec => (
                <div key={sec.id} className="bg-slate-950 border border-slate-800 py-2 sm:py-2.5 pl-4 sm:pl-5 pr-2 rounded-xl flex items-center gap-3 sm:gap-4 group hover:border-slate-700 transition-all shadow-sm">
                  <span className="text-xs font-mono font-bold text-slate-300 uppercase tracking-tighter">{sec.name}</span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleOpenEditSection(sec)}
                      className="p-1.5 sm:p-2 text-slate-500 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                      title="Edit section name"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button 
                      onClick={() => deleteSectionRecord(sec.id)}
                      className={`p-1.5 sm:p-2 transition-all rounded-lg flex items-center gap-2 cursor-pointer ${
                        sectionToDelete === sec.id 
                          ? 'bg-red-500/10 text-red-400 px-3 border border-red-500/20' 
                          : 'text-slate-600 hover:text-red-400 hover:bg-red-500/5'
                      }`}
                    >
                      {sectionToDelete === sec.id ? <span className="text-[10px] font-black uppercase">Confirm?</span> : <Trash2 className="w-4 h-4" />}
                    </button>
                  </div>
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

      {/* User Registration Section */}
      <div className="bg-slate-900 p-5 sm:p-6 md:p-8 rounded-2xl md:rounded-[2rem] border border-slate-800 shadow-xl">
        <div className="flex items-center gap-2.5 sm:gap-3 mb-5 sm:mb-8">
          <div className="bg-white/10 p-1.5 sm:p-2 rounded-lg border border-white/20">
            <UserPlus className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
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
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 sm:px-4 py-3 sm:py-3.5 text-slate-100 outline-none focus:border-white transition-all font-medium text-sm"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 sm:mb-2 block">Email Address</label>
            <input
              type="email"
              required
              value={newUserEmail}
              onChange={e => setNewUserEmail(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 sm:px-4 py-3 sm:py-3.5 text-slate-100 outline-none focus:border-white transition-all font-medium text-sm"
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
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 sm:px-4 py-3 sm:py-3.5 text-slate-100 outline-none focus:border-white transition-all font-mono text-sm"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 sm:mb-2 block">Account Role</label>
            <div className="flex gap-2">
              <select
                value={newUserRole}
                onChange={e => setNewUserRole(e.target.value as UserRole)}
                className="flex-grow bg-slate-950 border border-slate-800 rounded-xl px-3.5 sm:px-4 py-3 sm:py-3.5 text-slate-100 outline-none focus:border-white transition-all font-bold text-[10px] uppercase tracking-widest appearance-none"
              >
                <option value="student">Student</option>
                <option value="professor">Professor</option>
                {isOwner && <option value="admin">Administrator</option>}
              </select>
              <button
                type="submit"
                disabled={isAddingUser}
                className="bg-white hover:bg-neutral-200 text-black font-bold rounded-xl px-4 sm:px-6 py-3 sm:py-3.5 transition-all shadow-lg border border-white shrink-0 cursor-pointer"
              >
                {isAddingUser ? <Loader2 className="w-5 h-5 animate-spin text-black" /> : <Plus className="w-5 h-5 text-black" />}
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
        <div className="mt-6 sm:mt-10 pt-6 sm:pt-8 border-t border-slate-800">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-8">
            
            {/* Enrollment Column */}
            <div className="bg-slate-950/20 p-4 sm:p-6 rounded-xl sm:rounded-2xl border border-slate-800/10 flex flex-col justify-between gap-4 sm:gap-6 hover:border-slate-800/30 transition-all">
              <div>
                <h3 className="text-slate-100 font-bold mb-1 flex items-center gap-2 text-sm uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
                  Bulk Student Enrollment
                </h3>
                <p className="text-slate-500 text-xs leading-relaxed mt-1">Automate massive identity registration using Excel protocol.</p>
              </div>
              
              <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                <button
                  onClick={downloadTemplate}
                  type="button"
                  className="flex-grow border border-slate-700 hover:border-slate-500 text-slate-300 hover:text-white px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all flex items-center justify-center gap-2 font-mono"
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
                    className="w-full bg-white hover:bg-neutral-200 text-black border border-white px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all flex items-center justify-center gap-2 sm:gap-3 disabled:opacity-50 font-mono shadow-sm cursor-pointer"
                  >
                    {isBulkUploadingFile ? (
                       <>
                         <Loader2 className="w-4 h-4 animate-spin text-black" />
                         Syncing {bulkUploadProgress.current}/{bulkUploadProgress.total}
                       </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4 text-black" />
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
                <h3 className="text-white font-bold mb-1 flex items-center gap-2 text-sm uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>
                  Bulk Student Delete
                </h3>
                <p className="text-slate-500 text-xs leading-relaxed mt-1">Permanently delete multiple student registry profiles using Excel list of emails.</p>
              </div>

              <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                <button
                  onClick={downloadDeleteTemplate}
                  type="button"
                  className="flex-grow border border-neutral-700 hover:border-neutral-500 text-neutral-300 hover:text-white px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all flex items-center justify-center gap-2 font-mono cursor-pointer"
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
                    className="w-full bg-neutral-900 hover:bg-neutral-800 text-white border border-neutral-700 hover:border-neutral-500 px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all flex items-center justify-center gap-2 sm:gap-3 disabled:opacity-50 font-mono shadow-sm cursor-pointer"
                  >
                    {isBulkDeletingFile ? (
                       <>
                         <Loader2 className="w-4 h-4 animate-spin text-white" />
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
      </div>

      {/* Section Blocks View & Account Management Workspace */}
      <div className="space-y-6">
        {/* If a section block is currently opened */}
        {activeSectionId ? (() => {
          const activeSec = sections.find(s => s.id === activeSectionId) || (
            activeSectionId === "unassigned" 
              ? { id: "unassigned", name: "Unassigned Students", adminUid: user.uid, createdAt: Date.now() } 
              : null
          );
          const activeStudents = activeSectionId === "unassigned"
            ? getUnassignedStudents()
            : activeSec
            ? getStudentsForSection(activeSec.id, activeSec.name)
            : [];
          const activeProfessors = activeSec && activeSectionId !== "unassigned"
            ? getProfessorsForSection(activeSec.id, activeSec.name)
            : [];
          const filteredActiveStudents = activeStudents.filter(u => {
            if (!searchQuery.trim()) return true;
            const q = searchQuery.trim().toLowerCase();
            return (u.displayName || "").toLowerCase().includes(q) || (u.email || "").toLowerCase().includes(q);
          });

          return (
            <div className="space-y-6">
              {/* Opened Section Workspace Header */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl md:rounded-[2rem] p-6 sm:p-8 space-y-6 shadow-xl relative overflow-hidden">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <button
                      onClick={() => {
                        setActiveSectionId(null);
                        setSelectedUserIds([]);
                        setSearchQuery("");
                      }}
                      className="p-2.5 bg-slate-950 hover:bg-white text-slate-400 hover:text-black rounded-xl border border-slate-800 hover:border-white transition-all cursor-pointer group"
                      title="Back to all section blocks"
                    >
                      <ArrowLeft className="w-5 h-5 group-hover:-translate-x-0.5 transition-transform" />
                    </button>
                    <div>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500 font-mono">
                          Section Workspace
                        </span>
                        <span className="text-slate-600">&bull;</span>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-white border border-white/20">
                          {activeStudents.length} Students
                        </span>
                        {activeProfessors.length > 0 && (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-300 border border-slate-700">
                            {activeProfessors.length} Faculty
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2">
                          <BookOpen className="w-5 h-5 text-white" />
                          {activeSec?.name || "Active Section"}
                        </h2>
                        {activeSectionId !== "unassigned" && activeSec && (
                          <button
                            onClick={() => handleOpenEditSection(activeSec)}
                            className="p-1.5 px-2.5 bg-slate-950 hover:bg-white text-slate-400 hover:text-black rounded-lg border border-slate-800 hover:border-white transition-all cursor-pointer inline-flex items-center gap-1.5 text-xs font-bold font-mono shadow-sm"
                            title="Edit section name"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span className="text-[10px] uppercase tracking-wider hidden sm:inline">Rename</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {activeSectionId === "unassigned" ? (
                    <button
                      onClick={() => {
                        setAssignTargetStudent(null);
                        setSelectedSectionToAssign(sections[0]?.id || "");
                        setIsAssigningSectionModalOpen(true);
                      }}
                      className="px-4 py-2.5 bg-white hover:bg-neutral-200 text-black rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer shadow-lg border border-white self-start sm:self-auto"
                    >
                      <Tag className="w-4 h-4 text-black" />
                      <span>Assign to Section {selectedUserIds.length > 0 ? `(${selectedUserIds.length})` : ""}</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        setQuickAddError(null);
                        setIsQuickAddingStudent(true);
                      }}
                      className="px-4 py-2.5 bg-white hover:bg-neutral-200 text-black rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer shadow-lg border border-white self-start sm:self-auto"
                    >
                      <UserPlus className="w-4 h-4 text-black" />
                      <span>Enroll Student Here</span>
                    </button>
                  )}
                </div>

                {/* Search within Section */}
                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <div className="flex-grow relative">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      type="text"
                      placeholder={`Search students in ${activeSec?.name || 'this section'} by name or email...`}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl py-3 pl-11 pr-10 text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-white transition-all text-xs font-medium"
                    />
                    {searchQuery && (
                      <button
                        onClick={() => setSearchQuery("")}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-200"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => {
                        const ids = filteredActiveStudents.map(u => u.uid);
                        if (ids.every(id => selectedUserIds.includes(id))) {
                          setSelectedUserIds(prev => prev.filter(id => !ids.includes(id)));
                        } else {
                          setSelectedUserIds(prev => Array.from(new Set([...prev, ...ids])));
                        }
                      }}
                      className="px-4 py-3 bg-slate-950 hover:bg-slate-800 text-slate-300 hover:text-white rounded-xl border border-slate-800 text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Select All ({filteredActiveStudents.length})</span>
                    </button>
                  </div>
                </div>

                {/* Bulk Action Bar inside Opened Section */}
                <AnimatePresence>
                  {selectedUserIds.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      className="bg-neutral-950 p-4 sm:p-5 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border border-neutral-700 shadow-xl"
                    >
                      <div className="flex items-center gap-3">
                        <div className="bg-white/10 p-2 rounded-lg border border-white/20">
                          <CheckCircle2 className="w-4 h-4 text-white" />
                        </div>
                        <div>
                          <p className="text-white text-xs font-bold uppercase tracking-wider">
                            {selectedUserIds.length} Student{selectedUserIds.length > 1 ? "s" : ""} Selected
                          </p>
                          <p className="text-neutral-400 text-[10px]">Apply action to selected students in this section</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                        {activeSectionId === "unassigned" ? (
                          <button
                            onClick={() => {
                              setAssignTargetStudent(null);
                              setSelectedSectionToAssign(sections[0]?.id || "");
                              setIsAssigningSectionModalOpen(true);
                            }}
                            disabled={isBulkUpdating}
                            className="bg-white hover:bg-neutral-200 text-black px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all border border-white flex items-center gap-1.5 cursor-pointer shadow-md disabled:opacity-50"
                          >
                            <Tag className="w-3.5 h-3.5 text-black" />
                            <span>Assign {selectedUserIds.length} to Section</span>
                          </button>
                        ) : (
                          <button
                            onClick={async () => {
                              if (!window.confirm(`Remove ${selectedUserIds.length} students from section ${activeSec?.name}? (Their accounts will not be deleted)`)) return;
                              setIsBulkUpdating(true);
                              try {
                                for (const uid of selectedUserIds) {
                                  await removeStudentFromSection(uid, activeSec!.id);
                                }
                                setSelectedUserIds([]);
                                alert(`Removed selected students from ${activeSec?.name}.`);
                              } catch (err) {
                                console.error(err);
                              } finally {
                                setIsBulkUpdating(false);
                              }
                            }}
                            disabled={isBulkUpdating}
                            className="bg-neutral-800 hover:bg-neutral-700 text-white px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all border border-neutral-600 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                            Unassign from Section
                          </button>
                        )}

                        <button
                          onClick={handleBulkDeleteSelected}
                          disabled={isBulkUpdating}
                          className="bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete Accounts ({selectedUserIds.length})
                        </button>

                        <button
                          onClick={() => setSelectedUserIds([])}
                          className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
                          title="Deselect all"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Student Cards in Opened Section */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {filteredActiveStudents.length === 0 ? (
                  <div className="col-span-full py-16 text-center bg-slate-900/40 border border-dashed border-slate-800 rounded-3xl p-8 space-y-3">
                    <GraduationCap className="w-12 h-12 text-slate-700 mx-auto" />
                    <h4 className="text-base font-bold text-slate-200">
                      {searchQuery ? "No matching students in this section" : "No students currently enrolled in this section"}
                    </h4>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      {searchQuery 
                        ? `No students in ${activeSec?.name} matched "${searchQuery}".` 
                        : `Click "Enroll Student Here" or use the section assignment tools to add students to ${activeSec?.name}.`}
                    </p>
                    {activeSectionId !== "unassigned" && !searchQuery && (
                      <button
                        onClick={() => {
                          setQuickAddError(null);
                          setIsQuickAddingStudent(true);
                        }}
                        className="mt-3 px-5 py-2.5 bg-white text-black hover:bg-neutral-200 rounded-xl text-xs font-bold uppercase tracking-wider cursor-pointer shadow-lg"
                      >
                        Enroll First Student
                      </button>
                    )}
                  </div>
                ) : (
                  filteredActiveStudents.map((u) => {
                    const isSelected = selectedUserIds.includes(u.uid);
                    return (
                      <div
                        key={u.uid}
                        className="bg-slate-900 rounded-2xl border border-slate-800 p-5 sm:p-6 flex flex-col justify-between gap-5 group hover:border-slate-700 transition-all shadow-md relative overflow-hidden"
                      >
                        <div className="flex items-start justify-between gap-3 relative z-10">
                          <div className="flex items-start gap-3.5 min-w-0">
                            <button
                              onClick={() => toggleUserSelection(u.uid)}
                              className={`w-5 h-5 mt-1 rounded-md border flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                                isSelected ? 'bg-white text-black border-white shadow-md' : 'bg-slate-950 border-slate-700 hover:border-slate-500'
                              }`}
                            >
                              {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-black" />}
                            </button>

                            <div className="w-11 h-11 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center shrink-0">
                              <GraduationCap className="w-5 h-5 text-slate-400 group-hover:text-white transition-colors" />
                            </div>

                            <div className="min-w-0">
                              <h3 className="text-base font-bold text-slate-100 group-hover:text-white truncate">
                                {u.displayName}
                              </h3>
                              <p className="text-xs text-slate-400 font-mono mt-0.5 truncate">{u.email}</p>
                              
                              {/* Section Tags */}
                              <div className="flex flex-wrap gap-1.5 mt-2.5">
                                {(u.sections || []).map((secId) => {
                                  const sObj = sections.find(s => s.id === secId || s.name.toLowerCase() === secId.toLowerCase());
                                  const displayName = sObj ? sObj.name : secId;
                                  return (
                                    <span
                                      key={secId}
                                      className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-md border uppercase ${
                                        (secId === activeSectionId || displayName.toLowerCase() === activeSec?.name.toLowerCase())
                                          ? "bg-white text-black border-white"
                                          : "bg-slate-950 text-slate-400 border-slate-800"
                                      }`}
                                    >
                                      {displayName}
                                    </span>
                                  );
                                })}
                                {(!u.sections || u.sections.length === 0) && (
                                  <span className="text-[9px] text-amber-400/80 font-mono italic">No sections</span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Student Action Buttons */}
                        <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-800/80">
                          <div className="flex items-center gap-2">
                            {activeSectionId === "unassigned" && (
                              <button
                                onClick={() => {
                                  setAssignTargetStudent(u);
                                  setSelectedSectionToAssign(sections[0]?.id || "");
                                  setIsAssigningSectionModalOpen(true);
                                }}
                                className="px-3 py-1.5 bg-white hover:bg-neutral-200 text-black rounded-lg border border-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
                                title="Assign this student to an academic section"
                              >
                                <Tag className="w-3.5 h-3.5 text-black" />
                                <span>Assign Section</span>
                              </button>
                            )}

                            <button
                              onClick={() => handleOpenEditStudent(u)}
                              className="px-3 py-1.5 bg-slate-950 hover:bg-slate-800 text-slate-300 hover:text-white rounded-lg border border-slate-800 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                              title="Edit student name & sections"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>

                            {activeSectionId !== "unassigned" && activeSec && (
                              <button
                                onClick={() => removeStudentFromSection(u.uid, activeSec.id)}
                                className="px-3 py-1.5 bg-slate-950 hover:bg-amber-500/10 text-slate-400 hover:text-amber-300 rounded-lg border border-slate-800 hover:border-amber-500/30 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                                title={`Remove from section ${activeSec.name}`}
                              >
                                <UserMinus className="w-3.5 h-3.5" />
                                <span>Remove</span>
                              </button>
                            )}
                          </div>

                          <button
                            onClick={() => deleteUserRecord(u.uid, u.email)}
                            className={`p-1.5 sm:px-3 sm:py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 border font-mono cursor-pointer ${
                              userDeleteConfirm === u.uid 
                                ? 'bg-red-500 text-white border-red-400 shadow-md' 
                                : 'text-slate-500 hover:text-red-400 hover:bg-red-500/10 border-transparent hover:border-red-500/20'
                            }`}
                            title="Permanently delete account"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">{userDeleteConfirm === u.uid ? "Confirm?" : "Delete"}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })() : (
          /* Main Workspace: 3 Sections in a Row or Master Grid */
          <div className="space-y-6">
            {/* View Mode & Filter Tabs */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                <button
                  onClick={() => setViewMode("sections")}
                  className={`px-4 sm:px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                    viewMode === "sections"
                      ? "bg-white text-black border border-white shadow-lg"
                      : "bg-slate-900 text-slate-400 hover:text-white border border-slate-800"
                  }`}
                >
                  <Layers className="w-4 h-4" />
                  <span>Section Blocks (3 per Row)</span>
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-mono ${viewMode === "sections" ? "bg-black text-white" : "bg-slate-800 text-slate-300"}`}>
                    {sections.length}
                  </span>
                </button>

                <button
                  onClick={() => setViewMode("all")}
                  className={`px-4 sm:px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                    viewMode === "all"
                      ? "bg-white text-black border border-white shadow-lg"
                      : "bg-slate-900 text-slate-400 hover:text-white border border-slate-800"
                  }`}
                >
                  <Users className="w-4 h-4" />
                  <span>All Accounts Master Grid</span>
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-mono ${viewMode === "all" ? "bg-black text-white" : "bg-slate-800 text-slate-300"}`}>
                    {managedUsers.length}
                  </span>
                </button>
              </div>

              {viewMode === "sections" && (
                <div className="relative sm:w-72">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    type="text"
                    placeholder="Filter sections by name..."
                    value={sectionFilterQuery}
                    onChange={(e) => setSectionFilterQuery(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl py-2.5 pl-10 pr-9 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-white transition-all font-mono"
                  />
                  {sectionFilterQuery && (
                    <button
                      onClick={() => setSectionFilterQuery("")}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* When Section Blocks View (3 IN A ROW) is Active */}
            {viewMode === "sections" && (
              <div className="space-y-6">
                {/* 3 Sections in a Row Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {sections
                    .filter(s => s.name.toLowerCase().includes(sectionFilterQuery.toLowerCase()))
                    .map((sec) => {
                      const enrolledStudents = getStudentsForSection(sec.id, sec.name);
                      const assignedProfs = getProfessorsForSection(sec.id, sec.name);

                      return (
                        <div
                          key={sec.id}
                          className="bg-slate-900 rounded-3xl border border-slate-800 p-6 flex flex-col justify-between space-y-5 hover:border-slate-700 transition-all shadow-xl hover:shadow-2xl relative overflow-hidden group"
                        >
                          <div className="space-y-4">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="p-2.5 bg-white/10 rounded-2xl border border-white/20 text-white shrink-0">
                                  <BookOpen className="w-5 h-5 text-white" />
                                </div>
                                <div className="min-w-0">
                                  <h3 className="text-lg font-black text-white tracking-tight truncate group-hover:text-white transition-colors">
                                    {sec.name}
                                  </h3>
                                  <span className="text-[10px] text-slate-400 font-mono uppercase tracking-wider block">
                                    Academic Section
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  onClick={() => handleOpenEditSection(sec)}
                                  className="p-2 text-slate-500 hover:text-white rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
                                  title="Edit section name"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => deleteSectionRecord(sec.id)}
                                  className={`p-2 rounded-xl transition-all border cursor-pointer ${
                                    sectionToDelete === sec.id
                                      ? "bg-red-500 text-white border-red-400 shadow-md"
                                      : "text-slate-600 hover:text-red-400 border-transparent hover:border-red-500/20 hover:bg-red-500/5"
                                  }`}
                                  title="Delete this section"
                                >
                                  {sectionToDelete === sec.id ? (
                                    <span className="text-[10px] font-bold uppercase font-mono px-1">Confirm?</span>
                                  ) : (
                                    <Trash2 className="w-4 h-4" />
                                  )}
                                </button>
                              </div>
                            </div>

                            {/* Headcount Metrics Cards */}
                            <div className="grid grid-cols-2 gap-2.5 pt-1">
                              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3 text-center">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                                  Students
                                </span>
                                <p className="text-2xl font-black text-white font-mono mt-0.5">
                                  {enrolledStudents.length}
                                </p>
                              </div>

                              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3 text-center">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                                  Faculty
                                </span>
                                <p className="text-2xl font-black text-slate-300 font-mono mt-0.5">
                                  {assignedProfs.length}
                                </p>
                              </div>
                            </div>

                            {/* Enrolled Students Preview */}
                            <div className="space-y-1.5 pt-1">
                              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500 font-mono">
                                Student Roster ({enrolledStudents.length})
                              </span>
                              {enrolledStudents.length > 0 ? (
                                <div className="space-y-1">
                                  {enrolledStudents.slice(0, 3).map((st) => (
                                    <div key={st.uid} className="flex items-center gap-2 text-xs text-slate-300 bg-slate-950/40 px-2.5 py-1.5 rounded-lg border border-slate-800/60 truncate">
                                      <GraduationCap className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                      <span className="font-medium truncate">{st.displayName}</span>
                                    </div>
                                  ))}
                                  {enrolledStudents.length > 3 && (
                                    <p className="text-[10px] text-slate-500 font-mono italic pl-1">
                                      + {enrolledStudents.length - 3} more students enrolled
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <p className="text-xs text-slate-600 italic py-1">No students enrolled yet.</p>
                              )}
                            </div>
                          </div>

                          {/* Open Section & Manage Students Button */}
                          <button
                            onClick={() => {
                              setActiveSectionId(sec.id);
                              setSearchQuery("");
                              setSelectedUserIds([]);
                            }}
                            className="w-full py-3.5 px-4 bg-white hover:bg-neutral-200 text-black rounded-2xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-between shadow-xl border border-white cursor-pointer group/btn"
                          >
                            <span className="flex items-center gap-2">
                              <FolderOpen className="w-4 h-4 text-black" />
                              <span>Open Section</span>
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] font-mono bg-neutral-900 text-white px-2 py-0.5 rounded-md font-bold">
                                {enrolledStudents.length}
                              </span>
                              <ChevronRight className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform text-black" />
                            </div>
                          </button>
                        </div>
                      );
                    })}

                  {/* Unassigned Students Block (Always visible if there are unassigned students) */}
                  {getUnassignedStudents().length > 0 && (
                    <div className="bg-slate-900 rounded-3xl border border-dashed border-amber-500/40 p-6 flex flex-col justify-between space-y-5 shadow-xl relative overflow-hidden group">
                      <div className="space-y-4">
                        <div className="flex items-center gap-2.5">
                          <div className="p-2.5 bg-amber-500/10 rounded-2xl border border-amber-500/20 text-amber-400 shrink-0">
                            <AlertTriangle className="w-5 h-5 text-amber-400" />
                          </div>
                          <div>
                            <h3 className="text-lg font-black text-white tracking-tight">Unassigned Students</h3>
                            <span className="text-[10px] text-amber-400 font-mono uppercase tracking-wider block">
                              Pending Section Allocation
                            </span>
                          </div>
                        </div>

                        <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 text-center">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                            Unassigned Headcount
                          </span>
                          <p className="text-3xl font-black text-amber-400 font-mono mt-1">
                            {getUnassignedStudents().length}
                          </p>
                        </div>

                        <p className="text-xs text-slate-400 leading-relaxed">
                          Students registered in the university system who have not yet been assigned to an academic section.
                        </p>
                      </div>

                      <button
                        onClick={() => {
                          setActiveSectionId("unassigned");
                          setSearchQuery("");
                          setSelectedUserIds([]);
                        }}
                        className="w-full py-3.5 px-4 bg-amber-500 hover:bg-amber-400 text-black rounded-2xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-between shadow-xl cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <FolderOpen className="w-4 h-4 text-black" />
                          <span>Review & Assign</span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-black" />
                      </button>
                    </div>
                  )}

                  {/* Quick Create Section Card inside Grid */}
                  <div className="bg-slate-950/50 rounded-3xl border border-dashed border-slate-800 hover:border-slate-700 p-6 flex flex-col justify-between space-y-4 transition-all">
                    <div className="space-y-3">
                      <div className="flex items-center gap-2.5">
                        <div className="p-2.5 bg-white/5 rounded-2xl border border-white/10 text-white">
                          <Plus className="w-5 h-5 text-white" />
                        </div>
                        <div>
                          <h3 className="text-base font-bold text-white tracking-tight">Create Section</h3>
                          <span className="text-[10px] text-slate-500 uppercase tracking-wider block">
                            Add New 3-Column Block
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-slate-400">
                        Establish a new academic section block to organize students and delegate faculty access.
                      </p>
                    </div>

                    <form onSubmit={createSection} className="space-y-3">
                      <input
                        type="text"
                        placeholder="e.g. CS-2024-B"
                        value={newSectionName}
                        onChange={e => setNewSectionName(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl py-3 px-4 text-xs text-slate-100 outline-none focus:border-white transition-all font-mono"
                      />
                      <button
                        type="submit"
                        disabled={isCreatingSection || !newSectionName.trim()}
                        className="w-full bg-white hover:bg-neutral-200 text-black font-bold py-3 rounded-xl transition-all shadow-md text-xs uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
                      >
                        {isCreatingSection ? <Loader2 className="w-4 h-4 animate-spin text-black" /> : <Plus className="w-4 h-4 text-black" />}
                        <span>Create Section Block</span>
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            )}

            {/* When Master Grid View is Active */}
            {viewMode === "all" && (
              <div className="space-y-6">
                {/* Filters Bar */}
                <div className="flex flex-col md:flex-row gap-3 sm:gap-4">
                  <div className="flex-grow relative group">
                    <Search className="absolute left-4 sm:left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-white transition-colors" />
                    <input
                      id="admin-user-search-input"
                      type="text"
                      placeholder="Search by name, email, or section (e.g. CS-2021, 2025SAI)..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl sm:rounded-2xl py-3.5 sm:py-4 pl-11 sm:pl-14 pr-10 sm:pr-12 text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-white transition-all text-xs sm:text-sm font-medium shadow-sm"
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
                    {(isOwner ? ["all", "student", "professor", "admin"] as const : ["all", "student", "professor"] as const).map(role => (
                      <button
                        key={role}
                        onClick={() => setRoleFilter(role)}
                        className={`px-3.5 sm:px-6 py-2.5 sm:py-3 rounded-lg sm:rounded-xl text-[9px] sm:text-[10px] font-bold uppercase tracking-widest transition-all whitespace-nowrap flex-1 md:flex-initial text-center cursor-pointer ${
                          roleFilter === role 
                            ? 'bg-white text-black shadow-lg border border-white font-bold' 
                            : 'text-slate-400 hover:text-white'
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
                      className="bg-neutral-900 p-6 rounded-3xl flex flex-col xl:flex-row items-start xl:items-center justify-between gap-6 shadow-2xl border border-neutral-700"
                    >
                      <div className="flex items-center gap-4 shrink-0">
                        <div className="bg-white/10 p-3 rounded-xl border border-white/20">
                          <CheckCircle2 className="w-5 h-5 text-white" />
                        </div>
                        <div className="flex flex-col">
                          <span className="text-white font-bold uppercase tracking-[0.1em] text-xs">
                            {selectedUserIds.length} Student{selectedUserIds.length > 1 ? "s" : ""} Selected
                          </span>
                          <p className="text-neutral-400 text-[10px] font-medium uppercase tracking-widest">
                            Select sections below to assign or unassign
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col lg:flex-row items-start lg:items-center gap-4 w-full xl:w-auto">
                        <div className="flex flex-wrap gap-2 items-center">
                          <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest font-mono mr-1">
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
                                    ? 'bg-white text-black border-white shadow-xl' 
                                    : 'bg-neutral-800 text-neutral-300 border-neutral-700 hover:text-white hover:border-neutral-500'
                                }`}
                              >
                                {isSelected && <CheckCircle2 className="w-3 h-3 text-black" />}
                                {s.name}
                              </button>
                            );
                          })}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            id="bulk-assign-sections-btn"
                            onClick={handleBulkAssign}
                            disabled={isBulkUpdating || bulkSections.length === 0}
                            className="bg-white text-black hover:bg-neutral-200 px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-[0.1em] transition-all disabled:opacity-40 flex items-center gap-2 shadow-xl border border-white cursor-pointer disabled:cursor-not-allowed"
                          >
                            {isBulkUpdating ? <Loader2 className="w-4 h-4 animate-spin text-black" /> : <UserPlus className="w-3.5 h-3.5 text-black" />}
                            Assign {bulkSections.length > 0 ? `(${bulkSections.length})` : ""}
                          </button>

                          <button
                            id="bulk-unassign-sections-btn"
                            onClick={handleBulkUnassign}
                            disabled={isBulkUpdating || bulkSections.length === 0}
                            className="bg-neutral-800 hover:bg-neutral-700 text-white px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-[0.1em] transition-all disabled:opacity-40 flex items-center gap-2 shadow-xl border border-neutral-600 cursor-pointer disabled:cursor-not-allowed font-sans"
                          >
                            {isBulkUpdating ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : <UserMinus className="w-3.5 h-3.5 text-white" />}
                            Unassign {bulkSections.length > 0 ? `(${bulkSections.length})` : ""}
                          </button>

                          <button
                            id="bulk-delete-selected-btn"
                            onClick={handleBulkDeleteSelected}
                            disabled={isBulkUpdating}
                            className="bg-neutral-900 border border-neutral-700 hover:border-neutral-500 hover:bg-neutral-800 text-neutral-300 hover:text-white px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-[0.1em] transition-all disabled:opacity-40 flex items-center gap-2 shadow-xl font-mono cursor-pointer"
                          >
                            {isBulkUpdating ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : <Trash2 className="w-3.5 h-3.5" />}
                            Delete
                          </button>

                          <button
                            id="bulk-deselect-users-btn"
                            onClick={() => {
                              setSelectedUserIds([]);
                              setBulkSections([]);
                            }}
                            className="bg-neutral-800 hover:bg-neutral-700 text-white p-2.5 rounded-xl transition-all border border-neutral-700 cursor-pointer"
                            title="Cancel selection"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Bulk Select Control */}
                {filteredUsers.length > 0 && (
                  <div className="flex flex-wrap justify-between items-center gap-3 px-2">
                    <button 
                      onClick={selectAllFiltered}
                      className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 hover:text-white transition-colors flex items-center gap-3 font-mono cursor-pointer"
                    >
                      <div className={`w-5 h-5 rounded-md border flex items-center justify-center transition-all ${filteredUsers.every(u => u.role !== 'student' || selectedUserIds.includes(u.uid)) ? 'bg-white text-black border-white' : 'bg-slate-950 border-slate-700'}`}>
                        {filteredUsers.every(u => u.role !== 'student' || selectedUserIds.includes(u.uid)) && <CheckCircle2 className="w-3.5 h-3.5 text-black" />}
                      </div>
                      Bulk Select Students
                    </button>
                    <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-500 font-mono">
                      System Index: {filteredUsers.length} Nodes Loaded
                    </p>
                  </div>
                )}

                {/* Users Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {filteredUsers.length === 0 && (
                    <div className="col-span-full py-16 text-center bg-slate-900/40 border border-dashed border-slate-800 rounded-3xl p-8">
                      <Users className="w-12 h-12 text-slate-700 mx-auto mb-4" />
                      <h4 className="text-base font-semibold text-slate-300">No accounts matched your search</h4>
                      <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                        {searchQuery ? `No accounts found for "${searchQuery}".` : "No accounts match the selected role filter."}
                      </p>
                    </div>
                  )}

                  <AnimatePresence>
                    {filteredUsers.map((u) => (
                      <motion.div
                        key={u.uid}
                        layout
                        initial={{ opacity: 0, scale: 0.98 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="bg-slate-900 rounded-2xl md:rounded-[2rem] border border-slate-800 p-5 sm:p-6 md:p-8 flex flex-col gap-5 sm:gap-6 md:gap-8 group hover:border-neutral-700 transition-all shadow-lg hover:shadow-white/5 relative overflow-hidden"
                      >
                        <div className="flex items-start justify-between relative z-10">
                          <div className="flex gap-3.5 sm:gap-6 min-w-0">
                            {u.role === 'student' && (
                              <div className="pt-1.5 sm:pt-2 shrink-0">
                                <button
                                  onClick={() => toggleUserSelection(u.uid)}
                                  className={`w-5 h-5 sm:w-6 sm:h-6 rounded-lg border flex items-center justify-center transition-all cursor-pointer ${selectedUserIds.includes(u.uid) ? 'bg-white text-black border-white shadow-lg' : 'bg-slate-950 border-slate-800 group-hover:border-slate-600 scale-105'}`}
                                >
                                  {selectedUserIds.includes(u.uid) && <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-black" />}
                                </button>
                              </div>
                            )}
                            <div className={`w-12 h-12 sm:w-16 sm:h-16 rounded-xl sm:rounded-2xl flex items-center justify-center bg-slate-950 border border-slate-800 shadow-inner group-hover:border-white/30 transition-colors shrink-0`}>
                              {u.role === 'student' ? <GraduationCap className="text-slate-400 group-hover:text-white transition-colors shrink-0 w-6 h-6 sm:w-8 sm:h-8" /> : u.role === 'professor' ? <Briefcase className="text-slate-400 group-hover:text-white transition-colors shrink-0 w-6 h-6 sm:w-8 sm:h-8" /> : <ShieldCheck className="text-slate-400 group-hover:text-white transition-colors shrink-0 w-6 h-6 sm:w-8 sm:h-8" />}
                            </div>
                            <div className="min-w-0">
                              <h3 className="text-base sm:text-xl font-bold text-slate-100 group-hover:text-white mb-0.5 sm:mb-1 transition-colors truncate">{u.displayName}</h3>
                              <p className="text-[11px] sm:text-xs text-slate-500 font-mono italic mb-2 sm:mb-3 opacity-80 break-all">{u.email}</p>
                              <div className="flex gap-2">
                                <span className={`text-[8px] sm:text-[9px] font-black uppercase tracking-[0.15em] sm:tracking-[0.2em] px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full border border-white/20 bg-white/5 text-white`}>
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
                              <div className="flex items-center justify-between mb-4">
                                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Student Enrolled Sections</label>
                                <button
                                  onClick={() => handleOpenEditStudent(u)}
                                  className="text-[10px] font-bold text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  Edit Student
                                </button>
                              </div>
                              <div className="flex flex-wrap gap-2">
                                {sections.map(s => {
                                  const isSelected = u.sections?.includes(s.id);
                                  return (
                                    <button
                                      key={s.id}
                                      onClick={() => toggleStudentSection(u.uid, s.id, isSelected)}
                                      className={`px-4 py-2 rounded-xl text-[9px] font-bold uppercase tracking-widest transition-all flex items-center gap-2 border font-mono cursor-pointer ${
                                        isSelected 
                                          ? 'bg-white text-black font-bold border-white' 
                                          : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-600'
                                      }`}
                                    >
                                      {isSelected ? <CheckCircle2 className="w-3.5 h-3.5 text-black" /> : <Plus className="w-3.5 h-3.5" />}
                                      {s.name}
                                    </button>
                                  );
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
                                    <span key={secId} className="bg-white/10 text-white border border-white/20 text-[10px] font-bold uppercase tracking-widest py-2 pl-4 pr-3 rounded-xl flex items-center gap-3 font-mono">
                                      {sec.name}
                                      <button 
                                        onClick={() => removeAssignedSection(u.uid, secId)}
                                        className="hover:text-slate-300 transition-colors cursor-pointer"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </span>
                                  );
                                })}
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
                                  className="flex-grow bg-slate-950 border border-slate-800 rounded-xl py-4 px-5 text-xs text-slate-300 outline-none focus:border-white font-bold uppercase tracking-widest appearance-none"
                                >
                                  <option value="">Grant Access to Section...</option>
                                  {sections.filter(s => !u.assignedSections?.includes(s.id)).map(sec => (
                                    <option key={sec.id} value={sec.id}>{sec.name}</option>
                                  ))}
                                </select>
                                <button 
                                  type="submit"
                                  className="p-4 bg-white hover:bg-neutral-200 text-black rounded-xl transition-all shadow-lg border border-white cursor-pointer"
                                >
                                  <Plus className="w-5 h-5 font-bold text-black" />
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
                              className={`flex items-center gap-2 px-6 py-3 rounded-2xl text-[9px] font-bold uppercase tracking-[0.2em] transition-all border font-mono cursor-pointer ${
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
            )}
          </div>
        )}

        {/* Modal: Edit Student Profile & Sections */}
        <AnimatePresence>
          {editingStudent && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                className="bg-neutral-950 border border-neutral-800 rounded-3xl w-full max-w-lg p-6 sm:p-8 space-y-6 shadow-2xl"
              >
                <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-white/10 text-white border border-white/20">
                      <Edit3 className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-white">Edit Student Details</h3>
                      <p className="text-xs text-neutral-400 font-mono">{editingStudent.email}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setEditingStudent(null)}
                    className="p-2 text-neutral-400 hover:text-white rounded-lg transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleSaveEditStudent} className="space-y-5">
                  <div>
                    <label className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest block mb-2">
                      Full Display Name
                    </label>
                    <input
                      type="text"
                      required
                      value={editStudentName}
                      onChange={e => setEditStudentName(e.target.value)}
                      className="w-full bg-black border border-neutral-800 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-white transition-all font-medium"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest block mb-2">
                      Enrolled Academic Sections
                    </label>
                    <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto p-3 bg-neutral-900/60 rounded-xl border border-neutral-800">
                      {sections.map(s => {
                        const isChecked = editStudentSections.includes(s.id) || editStudentSections.includes(s.name);
                        return (
                          <button
                            type="button"
                            key={s.id}
                            onClick={() => {
                              setEditStudentSections(prev => 
                                isChecked 
                                  ? prev.filter(x => x !== s.id && x !== s.name)
                                  : [...prev, s.id]
                              );
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold uppercase transition-all flex items-center gap-1.5 cursor-pointer border ${
                              isChecked 
                                ? "bg-white text-black border-white shadow-md" 
                                : "bg-black text-neutral-400 border-neutral-800 hover:border-neutral-600 hover:text-white"
                            }`}
                          >
                            {isChecked && <CheckCircle2 className="w-3.5 h-3.5 text-black" />}
                            {s.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-3 border-t border-neutral-800">
                    <button
                      type="button"
                      onClick={() => setEditingStudent(null)}
                      className="px-4 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-neutral-300 rounded-xl text-xs font-bold transition-all cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingStudent}
                      className="px-6 py-2.5 bg-white hover:bg-neutral-200 text-black rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer shadow-lg disabled:opacity-50"
                    >
                      {isSavingStudent ? <Loader2 className="w-4 h-4 animate-spin text-black" /> : null}
                      Save Changes
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Modal: Quick Enroll Student directly in section */}
        <AnimatePresence>
          {isQuickAddingStudent && activeSectionId && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                className="bg-neutral-950 border border-neutral-800 rounded-3xl w-full max-w-lg p-6 sm:p-8 space-y-6 shadow-2xl"
              >
                <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-white/10 text-white border border-white/20">
                      <UserPlus className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-white">Enroll Student in Section</h3>
                      <p className="text-xs text-neutral-400 font-mono">
                        Target Section: {sections.find(s => s.id === activeSectionId)?.name || activeSectionId}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setIsQuickAddingStudent(false)}
                    className="p-2 text-neutral-400 hover:text-white rounded-lg transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={(e) => handleQuickAddStudent(e, activeSectionId)} className="space-y-4">
                  <div>
                    <label className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest block mb-1.5">
                      Student Full Name
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Muhammad Ali"
                      value={quickStudentName}
                      onChange={e => setQuickStudentName(e.target.value)}
                      className="w-full bg-black border border-neutral-800 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-white transition-all font-medium"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest block mb-1.5">
                      Student University Email
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="e.g. 2021-ee-101@student.uet.edu.pk"
                      value={quickStudentEmail}
                      onChange={e => setQuickStudentEmail(e.target.value)}
                      className="w-full bg-black border border-neutral-800 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-white transition-all font-mono"
                    />
                    <p className="text-[10px] text-neutral-500 mt-1 font-mono">
                      Must end with @student.uet.edu.pk
                    </p>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest block mb-1.5">
                      Temporary / Initial Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      placeholder="Minimum 6 characters"
                      value={quickStudentPass}
                      onChange={e => setQuickStudentPass(e.target.value)}
                      className="w-full bg-black border border-neutral-800 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-white transition-all font-mono"
                    />
                  </div>

                  {quickAddError && (
                    <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-xs font-bold">
                      {quickAddError}
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-3 pt-3 border-t border-neutral-800">
                    <button
                      type="button"
                      onClick={() => setIsQuickAddingStudent(false)}
                      className="px-4 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-neutral-300 rounded-xl text-xs font-bold transition-all cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmittingQuickStudent}
                      className="px-6 py-2.5 bg-white hover:bg-neutral-200 text-black rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer shadow-lg disabled:opacity-50"
                    >
                      {isSubmittingQuickStudent ? <Loader2 className="w-4 h-4 animate-spin text-black" /> : <UserPlus className="w-4 h-4 text-black" />}
                      Enroll Student
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Modal: Edit Section Name */}
        <AnimatePresence>
          {editingSection && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                className="bg-neutral-950 border border-neutral-800 rounded-3xl w-full max-w-md p-6 sm:p-8 space-y-6 shadow-2xl"
              >
                <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-white/10 text-white border border-white/20">
                      <Edit3 className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-white">Edit Section Name</h3>
                      <p className="text-xs text-neutral-400 font-mono">ID: {editingSection.id}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setEditingSection(null)}
                    className="p-2 text-neutral-400 hover:text-white rounded-lg transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleSaveSectionName} className="space-y-4">
                  <div>
                    <label className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest block mb-1.5">
                      Academic Section Name
                    </label>
                    <input
                      type="text"
                      required
                      autoFocus
                      placeholder="e.g. CS-2024-A"
                      value={editSectionNameValue}
                      onChange={e => setEditSectionNameValue(e.target.value)}
                      className="w-full bg-black border border-neutral-800 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-white transition-all font-mono font-bold"
                    />
                    <p className="text-[10px] text-neutral-500 mt-1.5 leading-relaxed">
                      Renaming this section will seamlessly update student enrollments and assigned records across the portal.
                    </p>
                  </div>

                  {editSectionError && (
                    <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-xs font-bold">
                      {editSectionError}
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-3 pt-3 border-t border-neutral-800">
                    <button
                      type="button"
                      onClick={() => setEditingSection(null)}
                      className="px-4 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-neutral-300 rounded-xl text-xs font-bold transition-all cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isUpdatingSectionName || !editSectionNameValue.trim()}
                      className="px-6 py-2.5 bg-white hover:bg-neutral-200 text-black rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer shadow-lg disabled:opacity-50"
                    >
                      {isUpdatingSectionName ? <Loader2 className="w-4 h-4 animate-spin text-black" /> : null}
                      Save Section Name
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Modal: Assign Section to Student(s) */}
        <AnimatePresence>
          {isAssigningSectionModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                className="bg-neutral-950 border border-neutral-800 rounded-3xl w-full max-w-lg p-6 sm:p-8 space-y-6 shadow-2xl"
              >
                <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-white/10 text-white border border-white/20">
                      <Tag className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-white">
                        {assignTargetStudent 
                          ? `Assign Section: ${assignTargetStudent.displayName}`
                          : `Assign Section to ${selectedUserIds.length > 0 ? selectedUserIds.length : 'All'} Unassigned Students`}
                      </h3>
                      <p className="text-xs text-neutral-400 font-mono">
                        {assignTargetStudent 
                          ? assignTargetStudent.email 
                          : `${selectedUserIds.length > 0 ? selectedUserIds.length : getUnassignedStudents().length} student profile(s) selected`}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setIsAssigningSectionModalOpen(false);
                      setAssignTargetStudent(null);
                    }}
                    className="p-2 text-neutral-400 hover:text-white rounded-lg transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest block mb-2">
                      Select Target Academic Section
                    </label>
                    {sections.length === 0 ? (
                      <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-xl text-center space-y-2">
                        <p className="text-xs text-neutral-400">No academic sections created yet.</p>
                        <p className="text-[10px] text-neutral-500">Please establish a section first in the Section Blocks view.</p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto p-1">
                        {sections.map(s => {
                          const isSelected = selectedSectionToAssign === s.id;
                          const studentCount = getStudentsForSection(s.id, s.name).length;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => setSelectedSectionToAssign(s.id)}
                              className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between cursor-pointer ${
                                isSelected
                                  ? "bg-white text-black border-white shadow-lg"
                                  : "bg-neutral-900 text-neutral-300 border-neutral-800 hover:border-neutral-700 hover:text-white"
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-bold truncate">{s.name}</p>
                                <p className={`text-[10px] font-mono mt-0.5 ${isSelected ? "text-neutral-700" : "text-neutral-500"}`}>
                                  {studentCount} enrolled
                                </p>
                              </div>
                              {isSelected && <CheckCircle2 className="w-4 h-4 text-black shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <p className="text-[11px] text-neutral-400 leading-relaxed bg-neutral-900/50 p-3 rounded-xl border border-neutral-800/80">
                    💡 The selected student(s) will be immediately enrolled into this section and will see quizzes assigned to it.
                  </p>

                  <div className="flex items-center justify-end gap-3 pt-3 border-t border-neutral-800">
                    <button
                      type="button"
                      onClick={() => {
                        setIsAssigningSectionModalOpen(false);
                        setAssignTargetStudent(null);
                      }}
                      className="px-4 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-neutral-300 rounded-xl text-xs font-bold transition-all cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleAssignSectionToStudents}
                      disabled={isAssigningInProgress || !selectedSectionToAssign || sections.length === 0}
                      className="px-6 py-2.5 bg-white hover:bg-neutral-200 text-black rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer shadow-lg disabled:opacity-50"
                    >
                      {isAssigningInProgress ? <Loader2 className="w-4 h-4 animate-spin text-black" /> : <Tag className="w-4 h-4 text-black" />}
                      Confirm Section Assignment
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>

      <RoleApplicationsModal
        isOpen={isApplicationsModalOpen}
        onClose={() => setIsApplicationsModalOpen(false)}
        currentUser={user}
        onApplicationReviewed={() => loadData(true)}
      />
    </div>
  );
}