import { useState, useEffect, FormEvent, useRef, ChangeEvent } from "react";
import * as XLSX from "xlsx";
import { 
  getSecondaryAuth, 
  createUserWithEmailAndPassword 
} from "../lib/firebase";
import { api } from "../lib/api";
import { UserProfile, UserRole, Section } from "../types";
import { 
  Users, 
  Search, 
  Filter, 
  Plus, 
  X, 
  Trash2, 
  UserPlus, 
  Loader2, 
  AlertTriangle, 
  Download, 
  Upload, 
  FileSpreadsheet, 
  CheckCircle2, 
  ShieldCheck,
  GraduationCap,
  Briefcase,
  UserCheck,
  RefreshCw,
  Edit2
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface AccountsViewProps {
  currentUser: UserProfile;
}

export default function AccountsView({ currentUser }: AccountsViewProps) {
  const isOwner = currentUser.email === "7syedmudassarali@gmail.com" || currentUser.email === "syed.mudassaralishah13@gmail.com";
  const isAdmin = currentUser.role === "admin";

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<UserRole | "all">("all");
  const [sectionFilter, setSectionFilter] = useState<string>("all");

  // Modal: Add User
  const [isAddingUser, setIsAddingUser] = useState(false);
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserPass, setNewUserPass] = useState("");
  const [newName, setNewName] = useState("");
  const [newUserRole, setNewUserRole] = useState<UserRole>(isOwner ? "admin" : "student");
  const [newUserSections, setNewUserSections] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [isSubmittingUser, setIsSubmittingUser] = useState(false);

  // Modal: Edit User
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editRole, setEditRole] = useState<UserRole>("student");
  const [editSections, setEditSections] = useState<string[]>([]);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Delete confirmation
  const [userToDelete, setUserToDelete] = useState<UserProfile | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);

  // Bulk Upload State
  const [isBulkUploadingFile, setIsBulkUploadingFile] = useState(false);
  const [bulkUploadError, setBulkUploadError] = useState<string | null>(null);
  const [bulkUploadSuccess, setBulkUploadSuccess] = useState<string | null>(null);
  const [bulkUploadProgress, setBulkUploadProgress] = useState({ current: 0, total: 0 });
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Bulk Delete State
  const [isBulkDeletingFile, setIsBulkDeletingFile] = useState(false);
  const [bulkDeleteError, setBulkDeleteError] = useState<string | null>(null);
  const [bulkDeleteSuccess, setBulkDeleteSuccess] = useState<string | null>(null);
  const [bulkDeleteProgress, setBulkDeleteProgress] = useState({ current: 0, total: 0 });
  const bulkDeleteFileInputRef = useRef<HTMLInputElement>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [uList, sList] = await Promise.all([
        api.getUsers(),
        api.getSections()
      ]);
      setUsers(uList);
      setSections(sList);
    } catch (err) {
      console.error("AccountsView: Failed to load users/sections:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!newUserEmail || !newUserPass || !newName) return;

    setFormError(null);
    setFormSuccess(null);

    if (newUserRole === "student" && !newUserEmail.toLowerCase().endsWith("@student.uet.edu.pk")) {
      setFormError("Student email addresses must use the @student.uet.edu.pk domain.");
      return;
    }

    setIsSubmittingUser(true);
    const emailLower = newUserEmail.trim().toLowerCase();

    try {
      const secondaryAuth = getSecondaryAuth();
      let uid = "";
      const existingProfile = users.find(u => u.email.trim().toLowerCase() === emailLower);

      try {
        const userCredential = await createUserWithEmailAndPassword(secondaryAuth, emailLower, newUserPass.trim());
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
      const updatedAllowedAdmins = isOwner ? currentAllowedAdmins : Array.from(new Set([...currentAllowedAdmins, currentUser.uid]));

      const profile: UserProfile = {
        ...(existingProfile || {}),
        uid,
        email: emailLower,
        displayName: newName.trim(),
        photoURL: existingProfile?.photoURL || "",
        role: newUserRole,
        sections: newUserRole === "student" ? newUserSections : [],
        assignedSections: newUserRole === "professor" ? newUserSections : [],
        allowedAdminUids: updatedAllowedAdmins,
        createdAt: existingProfile?.createdAt || Date.now()
      };

      await api.saveUser(profile);
      await api.logActivity({
        type: "account",
        action: "User Account Created",
        details: `Created new ${newUserRole} account for ${profile.displayName} (${profile.email})`,
        userEmail: currentUser.email,
        userRole: currentUser.role,
        severity: "info"
      });

      setNewUserEmail("");
      setNewUserPass("");
      setNewName("");
      setNewUserSections([]);
      setFormSuccess(`Account for ${profile.displayName} created successfully.`);
      setTimeout(() => {
        setIsAddingUser(false);
        setFormSuccess(null);
      }, 1200);
      loadData();
    } catch (err: any) {
      console.error(err);
      setFormError(err.message || "Failed to create account.");
    } finally {
      setIsSubmittingUser(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingUser) return;
    setIsSavingEdit(true);
    try {
      const updated: UserProfile = {
        ...editingUser,
        role: editRole,
        sections: editRole === "student" ? editSections : editingUser.sections,
        assignedSections: editRole === "professor" ? editSections : editingUser.assignedSections
      };
      await api.saveUser(updated);
      await api.logActivity({
        type: "account",
        action: "User Profile Updated",
        details: `Updated role/sections for ${updated.email} to role '${updated.role}'`,
        userEmail: currentUser.email,
        userRole: currentUser.role,
        severity: "info"
      });
      setEditingUser(null);
      loadData();
    } catch (err) {
      console.error("Failed to update user:", err);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!userToDelete) return;
    setIsDeletingUser(true);
    try {
      await api.deleteUser(userToDelete.uid);
      await api.logActivity({
        type: "account",
        action: "User Account Deleted",
        details: `Deleted account for ${userToDelete.displayName} (${userToDelete.email})`,
        userEmail: currentUser.email,
        userRole: currentUser.role,
        severity: "warning"
      });
      setUserToDelete(null);
      loadData();
    } catch (err) {
      console.error("Failed to delete user:", err);
    } finally {
      setIsDeletingUser(false);
    }
  };

  // Bulk Upload (.xlsx)
  const handleBulkUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsBulkUploadingFile(true);
    setBulkUploadError(null);
    setBulkUploadSuccess(null);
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
            setBulkUploadError("No data records found in Excel file.");
            setIsBulkUploadingFile(false);
            return;
          }

          setBulkUploadProgress({ current: 0, total: data.length });
          const secondaryAuth = getSecondaryAuth();
          let successCount = 0;

          for (let i = 0; i < data.length; i++) {
            const row = data[i];
            const email = (row.email || row.Email || "").toString().trim().toLowerCase();
            const name = (row.name || row.Name || row.displayName || email.split("@")[0]).toString().trim();
            const password = (row.password || row.Password || "UetStudent123!").toString().trim();
            const sectionRaw = (row.section || row.Section || row.sections || "").toString().trim();
            const rowSections = sectionRaw ? sectionRaw.split(",").map((s: string) => s.trim()).filter(Boolean) : [];

            if (!email || !email.includes("@")) continue;

            let uid = "";
            const existing = users.find(u => u.email.trim().toLowerCase() === email);

            try {
              const cred = await createUserWithEmailAndPassword(secondaryAuth, email, password);
              uid = cred.user.uid;
              await secondaryAuth.signOut();
            } catch (authErr: any) {
              uid = existing?.uid || `bulk_${email.replace(/[^a-zA-Z0-9]/g, '_')}`;
            }

            const profile: UserProfile = {
              ...(existing || {}),
              uid,
              email,
              displayName: name,
              photoURL: existing?.photoURL || "",
              role: "student",
              sections: rowSections.length > 0 ? rowSections : (existing?.sections || []),
              allowedAdminUids: [currentUser.uid],
              createdAt: existing?.createdAt || Date.now()
            };

            await api.saveUser(profile);
            successCount++;
            setBulkUploadProgress({ current: i + 1, total: data.length });
          }

          setBulkUploadSuccess(`Successfully enrolled ${successCount} student accounts.`);
          await api.logActivity({
            type: "account",
            action: "Bulk Excel Enrollment",
            details: `Enrolled ${successCount} accounts from Excel file`,
            userEmail: currentUser.email,
            userRole: currentUser.role,
            severity: "info"
          });
          loadData();
        } catch (err: any) {
          setBulkUploadError(err.message || "Failed to process Excel spreadsheet.");
        } finally {
          setIsBulkUploadingFile(false);
          if (fileInputRef.current) fileInputRef.current.value = "";
        }
      };
      reader.readAsBinaryString(file);
    } catch (err: any) {
      setBulkUploadError(err.message || "File read error.");
      setIsBulkUploadingFile(false);
    }
  };

  // Bulk Delete (.xlsx)
  const handleBulkDelete = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsBulkDeletingFile(true);
    setBulkDeleteError(null);
    setBulkDeleteSuccess(null);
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
            setBulkDeleteError("No records found in delete spreadsheet.");
            setIsBulkDeletingFile(false);
            return;
          }

          setBulkDeleteProgress({ current: 0, total: data.length });
          let deletedCount = 0;

          for (let i = 0; i < data.length; i++) {
            const row = data[i];
            const email = (row.email || row.Email || "").toString().trim().toLowerCase();
            if (!email) continue;

            const targetUser = users.find(u => u.email.trim().toLowerCase() === email);
            if (targetUser) {
              await api.deleteUser(targetUser.uid);
              deletedCount++;
            }
            setBulkDeleteProgress({ current: i + 1, total: data.length });
          }

          setBulkDeleteSuccess(`Removed ${deletedCount} user accounts.`);
          await api.logActivity({
            type: "account",
            action: "Bulk Excel Deletion",
            details: `Removed ${deletedCount} accounts from registry via Excel batch`,
            userEmail: currentUser.email,
            userRole: currentUser.role,
            severity: "warning"
          });
          loadData();
        } catch (err: any) {
          setBulkDeleteError(err.message || "Failed to process bulk deletion.");
        } finally {
          setIsBulkDeletingFile(false);
          if (bulkDeleteFileInputRef.current) bulkDeleteFileInputRef.current.value = "";
        }
      };
      reader.readAsBinaryString(file);
    } catch (err: any) {
      setBulkDeleteError(err.message || "File read error.");
      setIsBulkDeletingFile(false);
    }
  };

  const exportAccountsToExcel = () => {
    const exportData = filteredUsers.map(u => ({
      UID: u.uid,
      Name: u.displayName,
      Email: u.email,
      Role: u.role.toUpperCase(),
      Sections: (u.role === 'professor' ? u.assignedSections : u.sections)?.join(", ") || "None",
      Created_At: u.createdAt ? new Date(u.createdAt).toISOString() : "N/A"
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Accounts");
    XLSX.writeFile(wb, `UET_Accounts_Export_${new Date().toISOString().split("T")[0]}.xlsx`);
  };

  const downloadSampleTemplate = () => {
    const template = [
      { Name: "Ali Khan", Email: "2022-cs-01@student.uet.edu.pk", Password: "Password123!", Section: "Section A" },
      { Name: "Fatima Noor", Email: "2022-cs-02@student.uet.edu.pk", Password: "Password123!", Section: "Section B" }
    ];
    const ws = XLSX.utils.json_to_sheet(template);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Students_Template");
    XLSX.writeFile(wb, "Student_Enrollment_Template.xlsx");
  };

  const downloadDeleteSampleTemplate = () => {
    const template = [
      { Email: "2022-cs-01@student.uet.edu.pk" },
      { Email: "2022-cs-02@student.uet.edu.pk" }
    ];
    const ws = XLSX.utils.json_to_sheet(template);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Delete_Template");
    XLSX.writeFile(wb, "Student_Delete_Template.xlsx");
  };

  // Filtered Users
  const filteredUsers = users.filter((u) => {
    const matchesSearch = 
      u.displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesRole = roleFilter === "all" || u.role === roleFilter;

    let matchesSection = true;
    if (sectionFilter !== "all") {
      const uSections = u.role === "professor" ? u.assignedSections || [] : u.sections || [];
      matchesSection = uSections.includes(sectionFilter);
    }

    return matchesSearch && matchesRole && matchesSection;
  });

  const totalStudents = users.filter(u => u.role === "student").length;
  const totalProfessors = users.filter(u => u.role === "professor").length;
  const totalAdmins = users.filter(u => u.role === "admin").length;

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header with Title & Stats */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-3 bg-indigo-600/20 text-indigo-400 rounded-2xl border border-indigo-500/30 shadow-lg shadow-indigo-950/50">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-2xl font-black tracking-tight text-slate-100 uppercase">
                Account <span className="text-indigo-400">Directory</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Centralized registry for students, faculty professors, and administrators
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={loadData}
            className="p-2.5 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 rounded-xl border border-slate-800 transition-colors"
            title="Refresh Directory"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          
          <button
            onClick={exportAccountsToExcel}
            className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-slate-300 font-bold rounded-xl border border-slate-700 hover:border-slate-600 transition-all text-xs flex items-center gap-2 shadow-sm"
          >
            <Download className="w-4 h-4 text-emerald-400" />
            Export Excel
          </button>

          {isAdmin && (
            <button
              onClick={() => setIsAddingUser(true)}
              className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl shadow-lg shadow-indigo-600/20 border border-indigo-500/40 transition-all text-xs flex items-center gap-2"
            >
              <UserPlus className="w-4 h-4" />
              Add Account
            </button>
          )}
        </div>
      </div>

      {/* KPI Metric Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Accounts</p>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-black text-slate-100 mt-2">{users.length}</p>
          <p className="text-[10px] text-slate-500 mt-1">Active registered entries</p>
        </div>

        <div className="bg-emerald-950/20 border border-emerald-500/20 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">Students</p>
            <GraduationCap className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-black text-emerald-200 mt-2">{totalStudents}</p>
          <p className="text-[10px] text-emerald-500/70 mt-1">@student.uet.edu.pk</p>
        </div>

        <div className="bg-amber-950/20 border border-amber-500/20 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-amber-400 uppercase tracking-wider">Professors</p>
            <Briefcase className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-black text-amber-200 mt-2">{totalProfessors}</p>
          <p className="text-[10px] text-amber-500/70 mt-1">Faculty course leads</p>
        </div>

        <div className="bg-indigo-950/20 border border-indigo-500/20 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-indigo-400 uppercase tracking-wider">Admins</p>
            <ShieldCheck className="w-4 h-4 text-indigo-400" />
          </div>
          <p className="text-2xl font-black text-indigo-200 mt-2">{totalAdmins}</p>
          <p className="text-[10px] text-indigo-500/70 mt-1">System orchestrators</p>
        </div>
      </div>

      {/* Bulk Operations Toolbar (Admins only) */}
      {isAdmin && (
        <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-indigo-400" />
                Batch Excel Account Orchestration
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Quickly import or delete multiple student records using structured Excel sheets
              </p>
            </div>
            
            <div className="flex items-center gap-2">
              <button
                onClick={downloadSampleTemplate}
                className="text-[11px] font-bold text-indigo-400 hover:text-indigo-300 underline flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" /> Sample Import File
              </button>
              <span className="text-slate-700">|</span>
              <button
                onClick={downloadDeleteSampleTemplate}
                className="text-[11px] font-bold text-red-400 hover:text-red-300 underline flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" /> Sample Delete File
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Upload Button */}
            <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-200">Bulk Enroll Students (.xlsx)</p>
                <p className="text-[10px] text-slate-500 truncate mt-0.5">Creates accounts & assigns sections automatically</p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleBulkUpload}
                disabled={isBulkUploadingFile}
                className="hidden"
                id="bulk-upload-input"
              />
              <label
                htmlFor="bulk-upload-input"
                className="px-3.5 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 font-bold rounded-lg cursor-pointer text-xs flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                {isBulkUploadingFile ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {bulkUploadProgress.current}/{bulkUploadProgress.total}
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5" />
                    Upload Excel
                  </>
                )}
              </label>
            </div>

            {/* Bulk Delete Button */}
            <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-200">Bulk Remove Students (.xlsx)</p>
                <p className="text-[10px] text-slate-500 truncate mt-0.5">Deletes matching accounts listed in spreadsheet</p>
              </div>
              <input
                ref={bulkDeleteFileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleBulkDelete}
                disabled={isBulkDeletingFile}
                className="hidden"
                id="bulk-delete-input"
              />
              <label
                htmlFor="bulk-delete-input"
                className="px-3.5 py-2 bg-red-600/20 hover:bg-red-600/30 text-red-300 border border-red-500/30 font-bold rounded-lg cursor-pointer text-xs flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                {isBulkDeletingFile ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {bulkDeleteProgress.current}/{bulkDeleteProgress.total}
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Excel
                  </>
                )}
              </label>
            </div>
          </div>

          {bulkUploadSuccess && (
            <div className="p-3 bg-emerald-950/40 border border-emerald-500/30 rounded-xl text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              {bulkUploadSuccess}
            </div>
          )}

          {bulkUploadError && (
            <div className="p-3 bg-red-950/40 border border-red-500/30 rounded-xl text-xs text-red-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400" />
              {bulkUploadError}
            </div>
          )}

          {bulkDeleteSuccess && (
            <div className="p-3 bg-emerald-950/40 border border-emerald-500/30 rounded-xl text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              {bulkDeleteSuccess}
            </div>
          )}

          {bulkDeleteError && (
            <div className="p-3 bg-red-950/40 border border-red-500/30 rounded-xl text-xs text-red-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400" />
              {bulkDeleteError}
            </div>
          )}
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by student name, registration email, or UID..."
            className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as any)}
            className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 font-medium"
          >
            <option value="all">All Roles ({users.length})</option>
            <option value="student">Students ({totalStudents})</option>
            <option value="professor">Professors ({totalProfessors})</option>
            <option value="admin">Admins ({totalAdmins})</option>
          </select>

          <select
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 font-medium"
          >
            <option value="all">All Sections</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Accounts Directory Table */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/50 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                <th className="py-3.5 px-4">Account Profile</th>
                <th className="py-3.5 px-4">Role Classification</th>
                <th className="py-3.5 px-4">Allocated Sections</th>
                <th className="py-3.5 px-4">Registered Date</th>
                {isAdmin && <th className="py-3.5 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto text-indigo-500 mb-2" />
                    Querying Cloudflare D1 Account Registry...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500">
                    No matching accounts found for the current query or filter.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const uSections = u.role === "professor" ? u.assignedSections || [] : u.sections || [];
                  const isCurrent = u.uid === currentUser.uid;

                  return (
                    <tr key={u.uid} className="hover:bg-slate-800/30 transition-colors">
                      {/* Name & Email */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="relative">
                            {u.photoURL ? (
                              <img
                                src={u.photoURL}
                                alt={u.displayName}
                                className="w-8 h-8 rounded-xl object-cover border border-slate-700"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-slate-300 text-[10px]">
                                {u.displayName.substring(0, 2).toUpperCase()}
                              </div>
                            )}
                          </div>
                          <div>
                            <p className="font-bold text-slate-200 text-xs flex items-center gap-1.5">
                              {u.displayName}
                              {isCurrent && (
                                <span className="text-[9px] px-1.5 py-0.2 bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 rounded font-normal">
                                  You
                                </span>
                              )}
                            </p>
                            <p className="text-[10px] text-slate-400 font-mono mt-0.5">{u.email}</p>
                          </div>
                        </div>
                      </td>

                      {/* Role Badge */}
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                            u.role === "admin"
                              ? "bg-indigo-500/10 text-indigo-400 border-indigo-500/30"
                              : u.role === "professor"
                              ? "bg-amber-500/10 text-amber-400 border-amber-500/30"
                              : "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                          }`}
                        >
                          {u.role === "admin" ? (
                            <ShieldCheck className="w-3 h-3" />
                          ) : u.role === "professor" ? (
                            <Briefcase className="w-3 h-3" />
                          ) : (
                            <GraduationCap className="w-3 h-3" />
                          )}
                          {u.role}
                        </span>
                      </td>

                      {/* Sections */}
                      <td className="py-3.5 px-4">
                        {uSections.length === 0 ? (
                          <span className="text-[11px] text-slate-500 italic">No sections</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {uSections.map((sec) => (
                              <span
                                key={sec}
                                className="px-2 py-0.5 bg-slate-800 text-slate-300 rounded text-[10px] font-medium border border-slate-700/60"
                              >
                                {sec}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      {/* Created Date */}
                      <td className="py-3.5 px-4 text-slate-400 text-[11px]">
                        {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : "Historical"}
                      </td>

                      {/* Actions */}
                      {isAdmin && (
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => {
                                setEditingUser(u);
                                setEditRole(u.role);
                                setEditSections(u.role === "professor" ? u.assignedSections || [] : u.sections || []);
                              }}
                              className="p-1.5 text-slate-400 hover:text-indigo-400 hover:bg-slate-800 rounded-lg transition-colors"
                              title="Edit user profile & sections"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>

                            {!isCurrent && (
                              <button
                                onClick={() => setUserToDelete(u)}
                                className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                                title="Delete account"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Add User Form */}
      <AnimatePresence>
        {isAddingUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl p-6 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div className="flex items-center gap-2.5">
                  <UserPlus className="w-5 h-5 text-indigo-400" />
                  <h3 className="font-bold text-slate-100 text-base uppercase">Create Portal Account</h3>
                </div>
                <button
                  onClick={() => setIsAddingUser(false)}
                  className="text-slate-400 hover:text-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreateUser} className="space-y-4 text-xs">
                <div>
                  <label className="block text-slate-400 font-bold mb-1 uppercase text-[10px]">Full Name</label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g., Ali Ahmed"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1 uppercase text-[10px]">Official Email Address</label>
                  <input
                    type="email"
                    required
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    placeholder={newUserRole === "student" ? "registration@student.uet.edu.pk" : "user@uet.edu.pk"}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                  {newUserRole === "student" && (
                    <p className="text-[10px] text-slate-500 mt-1">Student email addresses must end with @student.uet.edu.pk</p>
                  )}
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1 uppercase text-[10px]">Initial Password</label>
                  <input
                    type="password"
                    required
                    value={newUserPass}
                    onChange={(e) => setNewUserPass(e.target.value)}
                    placeholder="Enter secure initial password"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1 uppercase text-[10px]">Role Assignment</label>
                  <select
                    value={newUserRole}
                    onChange={(e) => {
                      setNewUserRole(e.target.value as UserRole);
                      setNewUserSections([]);
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="student">Student</option>
                    <option value="professor">Professor / Faculty</option>
                    {isOwner && <option value="admin">Administrator</option>}
                  </select>
                </div>

                {/* Section Allocation */}
                <div>
                  <label className="block text-slate-400 font-bold mb-1 uppercase text-[10px]">
                    {newUserRole === "professor" ? "Assign Faculty Sections" : "Enroll Academic Sections"}
                  </label>
                  <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto p-2 bg-slate-950 border border-slate-800 rounded-xl">
                    {sections.length === 0 ? (
                      <p className="text-[10px] text-slate-500 italic p-1">No academic sections created yet.</p>
                    ) : (
                      sections.map((sec) => {
                        const isSelected = newUserSections.includes(sec.name);
                        return (
                          <button
                            type="button"
                            key={sec.id}
                            onClick={() => {
                              if (isSelected) {
                                setNewUserSections(newUserSections.filter(s => s !== sec.name));
                              } else {
                                setNewUserSections([...newUserSections, sec.name]);
                              }
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                              isSelected
                                ? "bg-indigo-600 text-white border-indigo-500"
                                : "bg-slate-900 text-slate-400 border-slate-800 hover:border-slate-700"
                            }`}
                          >
                            {sec.name}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                {formError && (
                  <div className="p-3 bg-red-950/40 border border-red-500/30 rounded-xl text-red-300 text-[11px] flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0" />
                    {formError}
                  </div>
                )}

                {formSuccess && (
                  <div className="p-3 bg-emerald-950/40 border border-emerald-500/30 rounded-xl text-emerald-300 text-[11px] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                    {formSuccess}
                  </div>
                )}

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsAddingUser(false)}
                    className="px-4 py-2 bg-slate-800 text-slate-300 font-bold rounded-xl hover:bg-slate-700 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingUser}
                    className="px-5 py-2 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-500 transition-all flex items-center gap-2 shadow-lg shadow-indigo-600/30"
                  >
                    {isSubmittingUser && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Confirm Registration
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal: Edit User */}
      <AnimatePresence>
        {editingUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl p-6 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div>
                  <h3 className="font-bold text-slate-100 text-base uppercase">Edit Account Access</h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">{editingUser.email}</p>
                </div>
                <button
                  onClick={() => setEditingUser(null)}
                  className="text-slate-400 hover:text-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <label className="block text-slate-400 font-bold mb-1 uppercase text-[10px]">Role</label>
                  <select
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as UserRole)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="student">Student</option>
                    <option value="professor">Professor / Faculty</option>
                    {isOwner && <option value="admin">Administrator</option>}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1 uppercase text-[10px]">Allocated Sections</label>
                  <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto p-2.5 bg-slate-950 border border-slate-800 rounded-xl">
                    {sections.length === 0 ? (
                      <p className="text-[10px] text-slate-500 italic p-1">No academic sections available.</p>
                    ) : (
                      sections.map((sec) => {
                        const isSelected = editSections.includes(sec.name);
                        return (
                          <button
                            type="button"
                            key={sec.id}
                            onClick={() => {
                              if (isSelected) {
                                setEditSections(editSections.filter(s => s !== sec.name));
                              } else {
                                setEditSections([...editSections, sec.name]);
                              }
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                              isSelected
                                ? "bg-indigo-600 text-white border-indigo-500"
                                : "bg-slate-900 text-slate-400 border-slate-800 hover:border-slate-700"
                            }`}
                          >
                            {sec.name}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                  <button
                    onClick={() => setEditingUser(null)}
                    className="px-4 py-2 bg-slate-800 text-slate-300 font-bold rounded-xl hover:bg-slate-700 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveEdit}
                    disabled={isSavingEdit}
                    className="px-5 py-2 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-500 transition-all flex items-center gap-2"
                  >
                    {isSavingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Save Changes
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal: Delete Confirmation */}
      <AnimatePresence>
        {userToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-slate-900 border border-red-500/30 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center gap-3 text-red-400">
                <AlertTriangle className="w-6 h-6 flex-shrink-0" />
                <h3 className="font-bold text-slate-100 text-base uppercase">Confirm Deletion</h3>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                Are you sure you want to permanently delete account{" "}
                <span className="font-bold text-slate-100">{userToDelete.displayName}</span> ({userToDelete.email})?
                This action will revoke all portal access immediately.
              </p>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={() => setUserToDelete(null)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 font-bold rounded-xl hover:bg-slate-700 text-xs transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteUser}
                  disabled={isDeletingUser}
                  className="px-5 py-2 bg-red-600 text-white font-bold rounded-xl hover:bg-red-500 text-xs flex items-center gap-2 shadow-lg shadow-red-600/30 transition-all"
                >
                  {isDeletingUser && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Delete Account
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
