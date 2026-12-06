import { ChangeEvent, useRef, useState } from 'react';
import { Download, Plus, Trash2, Upload, UserCheck, X } from 'lucide-react';
import { AVATAR_COLORS, getProfileLevel, Profile } from '../types/math';

interface ProfileModalProps {
  isOpen: boolean;
  profiles: Profile[];
  activeProfileId: string;
  onClose: () => void;
  onSelectProfile: (id: string) => void;
  onCreateProfile: (name: string, color: string, targetFastSec: number) => Promise<void>;
  onDeleteProfile: (id: string) => Promise<void>;
  onExportProfileCsv: (profile: Profile) => Promise<void>;
  onExportAllCsv: () => Promise<void>;
  onImportCsv: (csvText: string) => Promise<void>;
}

export function ProfileModal({
  isOpen,
  profiles,
  activeProfileId,
  onClose,
  onSelectProfile,
  onCreateProfile,
  onDeleteProfile,
  onExportProfileCsv,
  onExportAllCsv,
  onImportCsv,
}: ProfileModalProps) {
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(AVATAR_COLORS[0]);
  const [newTargetSec, setNewTargetSec] = useState(2.5);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await onCreateProfile(newName.trim(), newColor, newTargetSec);
      setNewName('');
      setStatusMsg('Profile created and selected.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const text = await file.text();
      await onImportCsv(text);
      setStatusMsg(`Imported progress from ${file.name}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'CSV import failed.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Profiles and Offline Data"
    >
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 sm:p-7 space-y-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
              Player Profiles & Local Backup
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Saved offline in IndexedDB · Export or import progress via CSV anytime
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {statusMsg && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium px-3.5 py-2.5 rounded-xl">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="bg-red-50 border border-red-200 text-red-800 text-xs font-medium px-3.5 py-2.5 rounded-xl">
            {errorMsg}
          </div>
        )}

        {/* Existing Profiles */}
        <div className="space-y-2.5">
          <h3 className="text-sm font-semibold text-slate-800">Switch Profile ({profiles.length})</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {profiles.map((prof) => {
              const isActive = prof.id === activeProfileId;
              const lvl = getProfileLevel(prof.xp);
              return (
                <div
                  key={prof.id}
                  className={`flex items-center justify-between gap-2 p-3 rounded-xl border transition-colors ${
                    isActive
                      ? 'bg-blue-50/60 border-[#1D5CE5]'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectProfile(prof.id);
                      onClose();
                    }}
                    className="flex items-center gap-3 text-left flex-1 min-w-0 cursor-pointer"
                  >
                    <span
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-display font-bold text-base shrink-0"
                      style={{ backgroundColor: prof.avatarColor }}
                    >
                      {prof.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 truncate flex items-center gap-1.5">
                        {prof.name}
                        {isActive && <UserCheck className="w-3.5 h-3.5 text-[#1D5CE5] shrink-0" />}
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        Lv.{lvl.level} · {prof.totalSolved} solved · {prof.xp} XP
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      title={`Export ${prof.name} CSV`}
                      onClick={() => onExportProfileCsv(prof)}
                      className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-white cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    {profiles.length > 1 && (
                      <button
                        type="button"
                        title={`Delete ${prof.name}`}
                        onClick={() => onDeleteProfile(prof.id)}
                        className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-white cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Create Profile Form */}
        <form onSubmit={handleCreate} className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
          <h3 className="text-sm font-semibold text-slate-800">Add New Profile</h3>
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-center">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Player name (e.g. Maya, Alex)"
              maxLength={24}
              className="px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-[#1D5CE5]"
            />
            <div className="flex items-center gap-2">
              {AVATAR_COLORS.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setNewColor(col)}
                  aria-label={`Select color ${col}`}
                  className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                    newColor === col ? 'ring-2 ring-offset-2 ring-slate-900 scale-110' : ''
                  }`}
                  style={{ backgroundColor: col }}
                />
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <label className="text-xs text-slate-600 flex items-center gap-2">
              Fast speed goal:
              <select
                value={newTargetSec}
                onChange={(e) => setNewTargetSec(Number(e.target.value))}
                className="bg-white border border-slate-300 rounded-lg px-2 py-1 font-mono text-xs text-slate-900"
              >
                <option value={1.5}>1.5s</option>
                <option value={2.5}>2.5s</option>
                <option value={4.0}>4.0s</option>
                <option value={6.0}>6.0s</option>
              </select>
            </label>
            <button
              type="submit"
              disabled={busy || !newName.trim()}
              className="px-4 py-2.5 bg-[#1D5CE5] hover:bg-[#174cc2] disabled:bg-slate-300 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Create Profile
            </button>
          </div>
        </form>

        {/* CSV Export & Import */}
        <div className="border-t border-slate-100 pt-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            Transfer or back up your entire math history as a standard CSV spreadsheet.
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onExportAllCsv}
              disabled={busy}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export All CSV
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={busy}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Import CSV
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
