import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Clock,
  GitBranch,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { DOCUMENT_TYPES, OFFICE_GROUPS } from '../../constants/options';
import { useDocTrack } from '../../context/DocTrackContext';
import type { OfficeInfo } from '../../types/doctrack';

interface StageDraft {
  uid: string;
  officeId: string;
  stageLabel: string;
  slaHours: number;
  approverRole: string;
}

export const OfficesPathsView: React.FC = () => {
  const {
    templates,
    offices,
    createOffice,
    updateOffice,
    deleteOffice,
    createTemplate,
    deleteTemplate,
  } = useDocTrack();

  const [selectedTemplateId, setSelectedTemplateId] = useState(templates[0]?.id ?? '');
  const [actionError, setActionError] = useState('');
  const [officeGroupFilter, setOfficeGroupFilter] = useState<string>('all');

  // Add / Edit Office Modal
  const [showOfficeModal, setShowOfficeModal] = useState(false);
  const [editingOffice, setEditingOffice] = useState<OfficeInfo | null>(null);
  const [officeCode, setOfficeCode] = useState('');
  const [officeName, setOfficeName] = useState('');
  const [officeGroup, setOfficeGroup] = useState('');
  const [officeBuilding, setOfficeBuilding] = useState('');
  const [officeHead, setOfficeHead] = useState('');
  const [officeBusy, setOfficeBusy] = useState(false);
  const [officeError, setOfficeError] = useState('');

  // Add Template Modal
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplDocType, setTplDocType] = useState(DOCUMENT_TYPES[0]);
  const [tplDesc, setTplDesc] = useState('');
  const [tplEstDays, setTplEstDays] = useState('1 - 3 working days');
  const [tplStages, setTplStages] = useState<StageDraft[]>([]);
  const [tplBusy, setTplBusy] = useState(false);
  const [tplError, setTplError] = useState('');

  useEffect(() => {
    if (templates.length === 0) {
      setSelectedTemplateId('');
    } else if (!templates.some((t) => t.id === selectedTemplateId)) {
      setSelectedTemplateId(templates[0].id);
    }
  }, [templates, selectedTemplateId]);

  const activeTemplate = templates.find((t) => t.id === selectedTemplateId) ?? templates[0];

  const openAddOfficeModal = () => {
    setEditingOffice(null);
    setOfficeCode('');
    setOfficeName('');
    setOfficeGroup(OFFICE_GROUPS[0]);
    setOfficeBuilding('');
    setOfficeHead('');
    setOfficeError('');
    setShowOfficeModal(true);
  };

  const openEditOfficeModal = (office: OfficeInfo) => {
    setEditingOffice(office);
    setOfficeCode(office.code);
    setOfficeName(office.name);
    setOfficeGroup(office.officeGroup || '');
    setOfficeBuilding(office.building);
    setOfficeHead(office.headName);
    setOfficeError('');
    setShowOfficeModal(true);
  };

  const handleSaveOffice = async (e: React.FormEvent) => {
    e.preventDefault();
    setOfficeError('');
    if (!officeCode.trim() || !officeName.trim()) {
      setOfficeError('Office code and office name are required.');
      return;
    }
    setOfficeBusy(true);
    try {
      const payload = {
        code: officeCode.trim().toUpperCase(),
        name: officeName.trim(),
        officeGroup: officeGroup.trim(),
        building: officeBuilding.trim(),
        headName: officeHead.trim(),
      };
      if (editingOffice) {
        await updateOffice(editingOffice.id, payload);
      } else {
        await createOffice(payload);
      }
      setShowOfficeModal(false);
      setEditingOffice(null);
      setOfficeCode('');
      setOfficeName('');
      setOfficeGroup('');
      setOfficeBuilding('');
      setOfficeHead('');
    } catch (err) {
      setOfficeError(err instanceof Error ? err.message : 'Unable to save office.');
    } finally {
      setOfficeBusy(false);
    }
  };

  const filteredOffices = offices.filter((office) => {
    if (officeGroupFilter === 'all') return true;
    if (officeGroupFilter === '__ungrouped') return !office.officeGroup;
    return office.officeGroup === officeGroupFilter;
  });

  const handleDeleteOffice = async (officeId: string) => {
    setActionError('');
    try {
      await deleteOffice(officeId);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete office.');
    }
  };

  const openTemplateModal = () => {
    setTplError('');
    setTplName('');
    setTplDocType(DOCUMENT_TYPES[0]);
    setTplDesc('');
    setTplEstDays('1 - 3 working days');
    setTplStages(
      offices.length > 0
        ? [
            {
              uid: `st-${Date.now()}`,
              officeId: offices[0].id,
              stageLabel: 'Initial Review & Endorsement',
              slaHours: 24,
              approverRole: 'Office Reviewing Officer',
            },
          ]
        : []
    );
    setShowTemplateModal(true);
  };

  const addTemplateStage = () => {
    if (offices.length === 0) return;
    setTplStages((prev) => [
      ...prev,
      {
        uid: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        officeId: offices[0].id,
        stageLabel: 'Approval & Release',
        slaHours: 24,
        approverRole: 'Office Approver',
      },
    ]);
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setTplError('');
    if (!tplName.trim() || !tplDocType.trim() || tplStages.length === 0) {
      setTplError('Template name, document type, and at least one stage are required.');
      return;
    }
    setTplBusy(true);
    try {
      await createTemplate({
        name: tplName.trim(),
        documentType: tplDocType.trim(),
        description: tplDesc.trim(),
        estimatedDays: tplEstDays.trim(),
        stages: tplStages.map((s) => ({
          officeId: s.officeId,
          stageLabel: s.stageLabel.trim() || 'Review & Endorsement',
          slaHours: s.slaHours,
          approverRole: s.approverRole.trim() || 'Office Reviewing Officer',
        })),
      });
      setShowTemplateModal(false);
    } catch (err) {
      setTplError(err instanceof Error ? err.message : 'Unable to create template.');
    } finally {
      setTplBusy(false);
    }
  };

  const handleDeleteTemplate = async (templateId: string) => {
    setActionError('');
    try {
      await deleteTemplate(templateId);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete template.');
    }
  };

  return (
    <div className="space-y-6">
      {actionError && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError('')}
            className="text-rose-500 hover:text-rose-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Campus Offices Directory */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-chmsu-700" />
              <h3 className="font-display text-base font-bold text-slate-900">
                Offices Directory ({offices.length})
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              Manage authorized campus offices and colleges available for user accounts and document
              approval routing.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={officeGroupFilter}
              onChange={(e) => setOfficeGroupFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-chmsu-600 focus:bg-white focus:outline-none"
            >
              <option value="all">All Office Groups ({offices.length})</option>
              {OFFICE_GROUPS.map((group) => (
                <option key={group} value={group}>
                  {group} ({offices.filter((o) => o.officeGroup === group).length})
                </option>
              ))}
              {offices.some((o) => !o.officeGroup) && (
                <option value="__ungrouped">
                  Other / Ungrouped ({offices.filter((o) => !o.officeGroup).length})
                </option>
              )}
            </select>
            <button
              type="button"
              onClick={openAddOfficeModal}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-chmsu-700 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-chmsu-800 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Office
            </button>
          </div>
        </div>

        {filteredOffices.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No offices found for this filter. Click <strong>Add Office</strong> above to register
            an office.
          </div>
        ) : (
          <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredOffices.map((office) => (
              <div
                key={office.id}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 transition hover:border-chmsu-300 hover:bg-white"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-chmsu-100 px-2 py-0.5 font-mono-code text-[11px] font-bold text-chmsu-900">
                    {office.code}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-500">
                      {office.avgTurnaroundHours > 0
                        ? `Avg ${office.avgTurnaroundHours}h · `
                        : ''}
                      {office.activeDocuments} active
                    </span>
                    <button
                      type="button"
                      onClick={() => openEditOfficeModal(office)}
                      title="Edit office"
                      className="rounded p-1 text-slate-400 hover:bg-chmsu-50 hover:text-chmsu-700 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteOffice(office.id)}
                      title="Delete office"
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="mt-2 text-sm font-bold text-slate-900">{office.name}</div>
                {office.officeGroup && (
                  <div className="mt-1 text-[11px] font-medium text-chmsu-800">
                    {office.officeGroup}
                  </div>
                )}
                {office.headName && (
                  <div className="mt-0.5 text-xs text-slate-600">{office.headName}</div>
                )}
                {office.building && (
                  <div className="mt-1 text-[11px] text-slate-400">{office.building}</div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Approval Paths Browser & Builder */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <GitBranch className="h-5 w-5 text-chmsu-700" />
              <h2 className="font-display text-lg font-extrabold text-slate-900">
                Approval Path Templates ({templates.length})
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Create reusable multi-office routing blueprints for quick selection during document
              submission.
            </p>
          </div>
          <button
            type="button"
            disabled={offices.length === 0}
            onClick={openTemplateModal}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-chmsu-700 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-chmsu-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Approval Path
          </button>
        </div>

        {templates.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-xs text-slate-500">
            {offices.length === 0
              ? 'Add at least one office above before creating reusable approval path templates.'
              : 'No approval path templates yet. Click Create Approval Path to define your own routing blueprint.'}
          </div>
        ) : (
          <>
            {/* Path Selector Tabs */}
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {templates.map((tpl) => {
                const active = tpl.id === activeTemplate?.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setSelectedTemplateId(tpl.id)}
                    className={`rounded-xl border p-3.5 text-left transition cursor-pointer ${
                      active
                        ? 'border-chmsu-600 bg-chmsu-50 ring-2 ring-chmsu-600/15'
                        : 'border-slate-200 bg-slate-50/60 hover:border-chmsu-300 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-chmsu-800">
                        {tpl.documentType}
                      </span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 ring-1 ring-slate-200">
                        {tpl.stages.length} stages
                      </span>
                    </div>
                    <div className="mt-1.5 text-xs font-bold text-slate-900">{tpl.name}</div>
                    <div className="mt-1 text-[11px] text-slate-500">Est. {tpl.estimatedDays}</div>
                  </button>
                );
              })}
            </div>

            {/* Active Path Sequence Inspector */}
            {activeTemplate && (
              <div className="mt-6 rounded-2xl border border-chmsu-200 bg-chmsu-50/40 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-extrabold text-chmsu-950">
                      {activeTemplate.name}
                    </h3>
                    {activeTemplate.description && (
                      <p className="mt-1 max-w-3xl text-xs text-slate-600">
                        {activeTemplate.description}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-chmsu-800 ring-1 ring-chmsu-200">
                      Est. {activeTemplate.estimatedDays}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteTemplate(activeTemplate.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>

                {/* Ordered Flow Strip */}
                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-lg bg-slate-800 px-2.5 py-1 font-semibold text-white">
                    Originating Unit
                  </span>
                  {activeTemplate.stages.map((st, idx) => (
                    <React.Fragment key={`${activeTemplate.id}-${idx}`}>
                      <ArrowRight className="h-3.5 w-3.5 text-chmsu-700" />
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-chmsu-300 bg-white px-2.5 py-1 font-semibold text-chmsu-950">
                        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-chmsu-700 text-[10px] font-bold text-white">
                          {idx + 1}
                        </span>
                        {st.officeName}
                      </span>
                    </React.Fragment>
                  ))}
                </div>

                {/* Stage Cards */}
                <div className="mt-5 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
                  {activeTemplate.stages.map((stage, idx) => (
                    <div
                      key={`${activeTemplate.id}-card-${idx}`}
                      className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="rounded-md bg-chmsu-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-chmsu-900">
                          Stage {idx + 1}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                          <Clock className="h-3 w-3" />
                          SLA {stage.slaHours}h
                        </span>
                      </div>
                      <div className="mt-2 text-sm font-bold text-slate-900">
                        {stage.officeName}
                      </div>
                      <div className="mt-1 text-xs font-semibold text-chmsu-700">
                        {stage.stageLabel}
                      </div>
                      <div className="mt-2.5 flex items-center gap-1.5 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                        <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                        {stage.approverRole}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Add Office Modal */}
      {showOfficeModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-chmsu-700" />
                <h3 className="font-display text-sm font-extrabold text-slate-900">
                  {editingOffice ? 'Edit Office' : 'Add New Office'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowOfficeModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveOffice} className="space-y-3 p-5 text-xs">
              {officeError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-800">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  {officeError}
                </div>
              )}
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Office Group <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={officeGroup}
                  onChange={(e) => setOfficeGroup(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                >
                  <option value="">-- Select Office Group --</option>
                  {OFFICE_GROUPS.map((group) => (
                    <option key={group} value={group}>
                      {group}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">
                    Office Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={officeName}
                    onChange={(e) => setOfficeName(e.target.value)}
                    placeholder="e.g., Office of the Registrar"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Code <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={officeCode}
                    onChange={(e) => setOfficeCode(e.target.value.toUpperCase())}
                    placeholder="e.g., REG"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono-code uppercase text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Office Head / Officer-in-Charge (Optional)
                </label>
                <input
                  type="text"
                  value={officeHead}
                  onChange={(e) => setOfficeHead(e.target.value)}
                  placeholder="Enter office head name"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Building / Location (Optional)
                </label>
                <input
                  type="text"
                  value={officeBuilding}
                  onChange={(e) => setOfficeBuilding(e.target.value)}
                  placeholder="Enter building or floor location"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowOfficeModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={officeBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-chmsu-700 px-4 py-2 font-bold text-white hover:bg-chmsu-800 disabled:opacity-60 cursor-pointer"
                >
                  {officeBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save Office
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Template Modal */}
      {showTemplateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-chmsu-700" />
                <h3 className="font-display text-sm font-extrabold text-slate-900">
                  Create Approval Path Template
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowTemplateModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateTemplate} className="space-y-4 p-5 text-xs">
              {tplError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-800">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  {tplError}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Template Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder="e.g., Standard Purchase Request Routing"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Document Type <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    list="template-doc-types"
                    value={tplDocType}
                    onChange={(e) => setTplDocType(e.target.value)}
                    placeholder="Select or enter document type"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                  />
                  <datalist id="template-doc-types">
                    {DOCUMENT_TYPES.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">Description</label>
                  <input
                    type="text"
                    value={tplDesc}
                    onChange={(e) => setTplDesc(e.target.value)}
                    placeholder="Optional notes on when to use this approval path"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Estimated Duration
                  </label>
                  <input
                    type="text"
                    value={tplEstDays}
                    onChange={(e) => setTplEstDays(e.target.value)}
                    placeholder="e.g., 2 - 3 working days"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-slate-700">
                    Ordered Approval Stages ({tplStages.length})
                  </label>
                  <button
                    type="button"
                    onClick={addTemplateStage}
                    className="inline-flex items-center gap-1 rounded-lg bg-chmsu-50 px-2.5 py-1 font-bold text-chmsu-800 hover:bg-chmsu-100 cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    Add Stage
                  </button>
                </div>

                {tplStages.map((stage, idx) => (
                  <div
                    key={stage.uid}
                    className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-12"
                  >
                    <div className="sm:col-span-4">
                      <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">
                        Stage {idx + 1} Office
                      </label>
                      <select
                        value={stage.officeId}
                        onChange={(e) =>
                          setTplStages((prev) =>
                            prev.map((s) =>
                              s.uid === stage.uid ? { ...s, officeId: e.target.value } : s
                            )
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-slate-900"
                      >
                        {offices.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.code} — {o.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-4">
                      <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">
                        Stage Label
                      </label>
                      <input
                        type="text"
                        value={stage.stageLabel}
                        onChange={(e) =>
                          setTplStages((prev) =>
                            prev.map((s) =>
                              s.uid === stage.uid ? { ...s, stageLabel: e.target.value } : s
                            )
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-slate-900"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">
                        SLA (hrs)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={stage.slaHours}
                        onChange={(e) =>
                          setTplStages((prev) =>
                            prev.map((s) =>
                              s.uid === stage.uid
                                ? { ...s, slaHours: Math.max(1, Number(e.target.value) || 24) }
                                : s
                            )
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-slate-900"
                      />
                    </div>
                    <div className="flex items-end justify-end sm:col-span-2">
                      <button
                        type="button"
                        disabled={tplStages.length <= 1}
                        onClick={() =>
                          setTplStages((prev) => prev.filter((s) => s.uid !== stage.uid))
                        }
                        className="rounded-lg border border-slate-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-35 cursor-pointer"
                        title="Remove stage"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTemplateModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={tplBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-chmsu-700 px-4 py-2 font-bold text-white hover:bg-chmsu-800 disabled:opacity-60 cursor-pointer"
                >
                  {tplBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save Template
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
