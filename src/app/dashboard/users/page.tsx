'use client';

import {
  Briefcase,
  GraduationCap,
  Lock,
  Mail,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { BrandBannerIllustration } from '@/components/brand-banner-illustration';
import { ConfirmModal } from '@/components/confirm-modal';
import { StyledSelect } from '@/components/styled-select';
import { useAdmin } from '@/lib/admin-context';
import {
  ApiClientError,
  createAccessRole,
  createStaffPerson,
  deleteAccessRole,
  getAccessRoles,
  getAssignableModules,
  getStaffPeople,
  resendStaffInvite,
  updateAccessRole,
  updateStaffPerson,
  type AccessChoice,
  type AccessRole,
  type AssignableModule,
  type ModuleAccessLevel,
  type StaffPerson,
  type StaffType,
  managesBilling,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { Loader } from '@/components/loader';
import { toast } from '@/lib/toast';
import NextImage from 'next/image';
import { canOptimizeImage } from '@/lib/images';

type Tab = 'people' | 'roles';

const INPUT_CLASS =
  'w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)]';

const ACCESS_LABELS: Record<ModuleAccessLevel, string> = {
  view: 'View Only',
  edit: 'View and Edit',
};

function errorText(error: unknown, fallback: string): string {
  return error instanceof ApiClientError ? error.message : fallback;
}

function accessChoiceOf(person: StaffPerson): AccessChoice {
  if (person.isAdministrator) return 'admin';
  return person.accessRole?.id ?? 'none';
}

function staffTypeLabel(type: StaffType | null): string {
  if (type === 'teaching') return 'Teaching';
  if (type === 'non_teaching') return 'Non-Teaching';
  return '—';
}

export default function UsersAndRolesPage() {
  const { bootstrap } = useAdmin();
  const [tab, setTab] = useState<Tab>('people');
  const [people, setPeople] = useState<StaffPerson[]>([]);
  const [roles, setRoles] = useState<AccessRole[]>([]);
  const [modules, setModules] = useState<AssignableModule[]>([]);
  const [loading, setLoading] = useState(true);
  const [locked, setLocked] = useState(false);
  /** Shown on the page when Users & Roles can't be loaded; other messages are toasts. */
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [personModalOpen, setPersonModalOpen] = useState(false);
  const [roleEditor, setRoleEditor] = useState<AccessRole | 'new' | null>(null);
  const [roleToDelete, setRoleToDelete] = useState<AccessRole | null>(null);
  const [deletingRole, setDeletingRole] = useState(false);

  const planIncludesRoles = bootstrap?.school.enabledModules.includes('roles') ?? false;

  const load = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    setLoading(true);
    try {
      const [peopleRes, rolesRes, modulesRes] = await Promise.all([
        getStaffPeople(token),
        getAccessRoles(token),
        getAssignableModules(token),
      ]);
      setPeople(peopleRes.people);
      setRoles(rolesRes.roles);
      setModules(modulesRes.modules);
      setLocked(false);
    } catch (error) {
      if (error instanceof ApiClientError && error.code === 'PLAN_UPGRADE_REQUIRED') {
        setLocked(true);
      } else {
        setLoadError(errorText(error, 'Users & Roles could not be loaded.'));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!bootstrap) return;
    if (!planIncludesRoles) {
      Promise.resolve().then(() => {
        setLocked(true);
        setLoading(false);
      });
      return;
    }
    void Promise.resolve().then(load);
  }, [bootstrap, planIncludesRoles, load]);

  const moduleNames = useMemo(
    () => new Map(modules.map((module) => [module.key, module.name])),
    [modules],
  );

  const filteredPeople = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return people;
    return people.filter((person) =>
      [person.firstName, person.lastName, person.email ?? '', person.accessRole?.name ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [people, search]);

  async function changePerson(
    person: StaffPerson,
    payload: Parameters<typeof updateStaffPerson>[2],
    successText: string,
  ) {
    const token = getAccessToken();
    if (!token) return;
    setBusyId(person.membershipId);
    try {
      const res = await updateStaffPerson(token, person.membershipId, payload);
      toast.success(res.inviteSent ? `${successText} An invite email is on its way.` : successText);
      await load();
    } catch (error) {
      toast.error(errorText(error, 'That change could not be saved.'));
    } finally {
      setBusyId(null);
    }
  }

  async function handleResendInvite(person: StaffPerson) {
    const token = getAccessToken();
    if (!token) return;
    setBusyId(person.membershipId);
    try {
      await resendStaffInvite(token, person.membershipId);
      toast.success(`Invite sent again to ${person.email}.`);
    } catch (error) {
      toast.error(errorText(error, 'The invite could not be sent.'));
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteRole() {
    const token = getAccessToken();
    if (!token || !roleToDelete) return;
    setDeletingRole(true);
    try {
      await deleteAccessRole(token, roleToDelete.id);
      toast.success(`${roleToDelete.name} deleted.`);
      setRoleToDelete(null);
      await load();
    } catch (error) {
      toast.error(errorText(error, 'The role could not be deleted.'));
      setRoleToDelete(null);
    } finally {
      setDeletingRole(false);
    }
  }

  if (!bootstrap) return null;

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
        <div className="relative z-10 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              Pro
            </span>
            <h1 className="text-2xl font-bold text-white tracking-tight">Users &amp; Roles</h1>
            <p className="text-sm text-white/80">
              Add staff and give each person only the modules they need.
            </p>
          </div>
          {!locked && (
            <button
              type="button"
              onClick={() => (tab === 'people' ? setPersonModalOpen(true) : setRoleEditor('new'))}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-bold cursor-pointer self-start sm:self-auto transition shadow-sm"
            >
              <Plus className="w-4 h-4" />
              {tab === 'people' ? 'Add Person' : 'New Role'}
            </button>
          )}
        </div>
        <BrandBannerIllustration />
      </div>

      {loadError && (
        <div role="alert" className="rounded-2xl px-4 py-3 text-sm border bg-red-50 border-red-200 text-red-700">
          {loadError}
        </div>
      )}

      {locked ? (
        <UpgradePanel />
      ) : (
        <>
          {/* Tabs */}
          <div className="flex gap-1 p-1 bg-white rounded-2xl shadow-sm border border-gray-100 w-fit">
            {(
              [
                { id: 'people', label: 'People', icon: Users, count: people.length },
                { id: 'roles', label: 'Roles', icon: ShieldCheck, count: roles.length },
              ] as Array<{ id: Tab; label: string; icon: typeof Users; count: number }>
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold transition-all cursor-pointer ${
                    tab === t.id ? 'bg-purple-600 text-white shadow-sm' : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {t.label}
                  <span
                    className={`text-xs px-1.5 py-0.5 rounded-full ${
                      tab === t.id ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {t.count}
                  </span>
                </button>
              );
            })}
          </div>

          {loading ? (
            <Loader block />
          ) : tab === 'people' ? (
            <section className="bg-[var(--krakye-surface)] rounded-3xl p-5 sm:p-6 border border-[var(--krakye-border)]/70 shadow-sm space-y-4">
              <div className="relative max-w-sm">
                <Search className="w-4 h-4 text-[var(--krakye-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name, email or role"
                  className={`${INPUT_CLASS} pl-10`}
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-sm">
                  <thead>
                    <tr className="text-left text-xs font-semibold text-[var(--krakye-muted)] border-b border-[var(--krakye-border)]">
                      <th className="py-2.5 pr-4 font-semibold">Name</th>
                      <th className="py-2.5 pr-4 font-semibold">Staff Type</th>
                      <th className="py-2.5 pr-4 font-semibold">Admin Panel Access</th>
                      <th className="py-2.5 pr-4 font-semibold">Status</th>
                      <th className="py-2.5 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPeople.map((person) => {
                      const isSelf = person.userId === bootstrap.user.id;
                      const busy = busyId === person.membershipId;
                      const hasAccess = accessChoiceOf(person) !== 'none';
                      return (
                        <tr key={person.membershipId} className="border-b border-[var(--krakye-border)]/60 last:border-0">
                          <td className="py-3 pr-4">
                            <div className="flex items-center gap-3">
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--krakye-tint)] text-[11px] font-bold text-[var(--krakye-purple)]">
                                {person.photoUrl ? (
                                  <NextImage src={person.photoUrl} width={36} height={36} unoptimized={!canOptimizeImage(person.photoUrl)} alt="" className="h-full w-full object-cover" />
                                ) : (
                                  `${person.firstName[0] ?? ''}${person.lastName[0] ?? ''}`.toUpperCase()
                                )}
                              </span>
                              <div className="min-w-0">
                                <p className="font-semibold text-[var(--krakye-text)] whitespace-nowrap">
                                  {person.firstName} {person.lastName}
                                  {isSelf && <span className="ml-1.5 text-xs font-medium text-[var(--krakye-muted)]">(You)</span>}
                                </p>
                                <p className="text-xs text-[var(--krakye-muted)] whitespace-nowrap">
                                  {person.email ?? person.phone ?? 'No sign-in'}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 pr-4 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 text-[var(--krakye-text)]">
                              {person.staffType === 'teaching' ? (
                                <GraduationCap className="w-4 h-4 text-[var(--krakye-muted)]" />
                              ) : (
                                <Briefcase className="w-4 h-4 text-[var(--krakye-muted)]" />
                              )}
                              {staffTypeLabel(person.staffType)}
                            </span>
                          </td>
                          <td className="py-3 pr-4 min-w-[220px]">
                            <StyledSelect
                              aria-label={`Admin panel access for ${person.firstName} ${person.lastName}`}
                              value={accessChoiceOf(person)}
                              disabled={isSelf || busy}
                              onChange={(e) =>
                                void changePerson(
                                  person,
                                  { access: e.target.value },
                                  `${person.firstName}'s access was updated.`,
                                )
                              }
                              className={INPUT_CLASS}
                            >
                              <option value="none">No Admin Access</option>
                              <option value="admin">Administrator (Everything)</option>
                              {roles.map((role) => (
                                <option key={role.id} value={role.id}>
                                  {role.name}
                                </option>
                              ))}
                            </StyledSelect>
                          </td>
                          <td className="py-3 pr-4 whitespace-nowrap">
                            {person.status === 'suspended' ? (
                              <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-xs font-semibold">Suspended</span>
                            ) : hasAccess && person.invitePending ? (
                              <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-xs font-semibold">Invite Pending</span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">Active</span>
                            )}
                          </td>
                          <td className="py-3 text-right whitespace-nowrap space-x-1.5">
                            {hasAccess && person.invitePending && person.email && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleResendInvite(person)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-text)] hover:bg-[var(--krakye-tint)] disabled:opacity-60 cursor-pointer"
                              >
                                <Mail className="w-3.5 h-3.5" />
                                Resend Invite
                              </button>
                            )}
                            {!isSelf && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void changePerson(
                                    person,
                                    { status: person.status === 'suspended' ? 'active' : 'suspended' },
                                    person.status === 'suspended'
                                      ? `${person.firstName} can sign in again.`
                                      : `${person.firstName} is suspended.`,
                                  )
                                }
                                className="px-3 py-1.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-text)] hover:bg-[var(--krakye-tint)] disabled:opacity-60 cursor-pointer"
                              >
                                {person.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {filteredPeople.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-sm text-[var(--krakye-muted)]">
                          {search ? 'No one matches your search.' : 'No staff yet. Add your first person.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          ) : (
            <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {roles.map((role) => (
                <article
                  key={role.id}
                  className="bg-[var(--krakye-surface)] rounded-3xl p-5 border border-[var(--krakye-border)]/70 shadow-sm flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-[var(--krakye-text)]">{role.name}</h3>
                      {role.description && (
                        <p className="text-xs text-[var(--krakye-muted)] mt-0.5">{role.description}</p>
                      )}
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-[var(--krakye-muted)]">
                      {role.memberCount} {role.memberCount === 1 ? 'Person' : 'People'}
                    </span>
                  </div>
                  <ul className="flex flex-wrap gap-1.5">
                    {role.modules.map((grant) => (
                      <li
                        key={grant.module}
                        className="px-2.5 py-1 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-xs font-semibold"
                      >
                        {moduleNames.get(grant.module) ?? grant.module}
                        <span className="font-medium text-[var(--krakye-muted)]"> · {ACCESS_LABELS[grant.access]}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setRoleEditor(role)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-text)] hover:bg-[var(--krakye-tint)] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setRoleToDelete(role)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                </article>
              ))}
              {roles.length === 0 && (
                <p className="text-sm text-[var(--krakye-muted)]">No roles yet. Create one for each kind of job, like Accountant.</p>
              )}
            </section>
          )}
        </>
      )}

      {personModalOpen && (
        <AddPersonModal
          roles={roles}
          onClose={() => setPersonModalOpen(false)}
          onSaved={async (text) => {
            setPersonModalOpen(false);
            toast.success(text);
            await load();
          }}
        />
      )}

      {roleEditor && (
        <RoleEditorModal
          role={roleEditor === 'new' ? null : roleEditor}
          modules={modules}
          onClose={() => setRoleEditor(null)}
          onSaved={async (text) => {
            setRoleEditor(null);
            toast.success(text);
            await load();
          }}
        />
      )}

      <ConfirmModal
        open={Boolean(roleToDelete)}
        title={`Delete ${roleToDelete?.name ?? 'Role'}?`}
        description={
          roleToDelete && roleToDelete.memberCount > 0
            ? `${roleToDelete.memberCount} ${roleToDelete.memberCount === 1 ? 'person holds' : 'people hold'} this role. Give them another role first.`
            : 'This role will be removed. You can create it again later.'
        }
        busy={deletingRole}
        onCancel={() => setRoleToDelete(null)}
        onConfirm={() => void handleDeleteRole()}
      />
    </div>
  );
}

function UpgradePanel() {
  const { bootstrap } = useAdmin();
  const canUpgrade = !bootstrap || managesBilling(bootstrap);
  return (
    <section className="bg-[var(--krakye-surface)] rounded-3xl p-6 sm:p-8 border border-[var(--krakye-border)]/70 shadow-sm max-w-2xl">
      <div className="w-11 h-11 rounded-2xl bg-[var(--krakye-tint)] text-[var(--krakye-purple)] flex items-center justify-center mb-4">
        <Lock className="w-5 h-5" />
      </div>
      <h2 className="text-lg font-bold text-[var(--krakye-text)]">Users &amp; Roles is part of Pro</h2>
      <p className="text-sm text-[var(--krakye-muted)] mt-1.5 leading-relaxed">
        Give your accountant only Fees, your librarian only the Library, and keep everything else
        with administrators. Upgrade to Pro to add staff with their own sign-in and role. Any roles
        you set up before are kept and come back when you upgrade.
      </p>
      {canUpgrade ? (
        <Link
          href="/dashboard/billing"
          className="mt-5 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-bold transition shadow-sm"
        >
          Upgrade to Pro
        </Link>
      ) : (
        <p className="mt-4 text-xs font-semibold text-[var(--krakye-purple)]">
          Ask the school owner to upgrade to Pro.
        </p>
      )}
    </section>
  );
}

function ModalFrame({
  title,
  onClose,
  onSubmit,
  children,
}: {
  title: string;
  onClose: () => void;
  onSubmit: (e: FormEvent) => void;
  children: ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-2xl rounded-3xl bg-white border border-[var(--krakye-border)] p-6 space-y-5 max-h-[90vh] overflow-y-auto shadow-xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[var(--krakye-text)]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-full hover:bg-gray-100 cursor-pointer"
          >
            <X className="w-4 h-4 text-[var(--krakye-muted)]" />
          </button>
        </div>
        {children}
      </form>
    </div>
  );
}

function AddPersonModal({
  roles,
  onClose,
  onSaved,
}: {
  roles: AccessRole[];
  onClose: () => void;
  onSaved: (text: string) => Promise<void>;
}) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [staffType, setStaffType] = useState<StaffType>('non_teaching');
  const [access, setAccess] = useState<AccessChoice>('none');
  const [sendInvite, setSendInvite] = useState(true);
  const [saving, setSaving] = useState(false);

  const emailRequired = staffType === 'teaching' || access !== 'none';

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token) return;
    if (emailRequired && !email.trim()) {
      toast.error(
        access !== 'none'
          ? 'An email is needed so they can sign in to the admin panel.'
          : 'Teaching staff need an email to sign in to the Teacher app.',
      );
      return;
    }
    setSaving(true);
    try {
      const res = await createStaffPerson(token, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        ...(email.trim() ? { email: email.trim() } : {}),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        staffType,
        access,
        sendInvite,
      });
      const name = `${res.person.firstName} ${res.person.lastName}`;
      await onSaved(res.inviteSent ? `${name} was added and an invite email is on its way.` : `${name} was added.`);
    } catch (err) {
      toast.error(errorText(err, 'This person could not be added.'));
      setSaving(false);
    }
  }

  return (
    <ModalFrame title="Add Person" onClose={onClose} onSubmit={handleSubmit}>

      <div className="flex gap-1 p-1 bg-gray-50 rounded-full border border-gray-100 w-fit">
        {(
          [
            { id: 'teaching', label: 'Teaching Staff' },
            { id: 'non_teaching', label: 'Non-Teaching Staff' },
          ] as Array<{ id: StaffType; label: string }>
        ).map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => setStaffType(option.id)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              staffType === option.id ? 'bg-purple-600 text-white shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="block">
          <span className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5">First Name</span>
          <input required value={firstName} onChange={(e) => setFirstName(e.target.value)} className={INPUT_CLASS} />
        </label>
        <label className="block">
          <span className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5">Last Name</span>
          <input required value={lastName} onChange={(e) => setLastName(e.target.value)} className={INPUT_CLASS} />
        </label>
        <label className="block">
          <span className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5">
            Email {emailRequired ? '' : <span className="font-normal text-[var(--krakye-muted)]">(Optional)</span>}
          </span>
          <input
            type="email"
            required={emailRequired}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={INPUT_CLASS}
          />
        </label>
        <label className="block">
          <span className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5">
            Phone <span className="font-normal text-[var(--krakye-muted)]">(Optional)</span>
          </span>
          <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={INPUT_CLASS} />
        </label>
      </div>

      <label className="block">
        <span className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5">Admin Panel Access</span>
        <StyledSelect value={access} onChange={(e) => setAccess(e.target.value)} className={INPUT_CLASS}>
          <option value="none">No Admin Access</option>
          <option value="admin">Administrator (Everything)</option>
          {roles.map((role) => (
            <option key={role.id} value={role.id}>
              {role.name}
            </option>
          ))}
        </StyledSelect>
        <span className="block text-xs text-[var(--krakye-muted)] mt-1.5">
          {access === 'none'
            ? staffType === 'teaching'
              ? 'They will use the Teacher app only.'
              : 'Kept on your staff list. They will not sign in.'
            : access === 'admin'
              ? 'Full access, including settings and Users & Roles. Billing stays with the school owner.'
              : 'Only the modules in this role.'}
        </span>
      </label>

      {access !== 'none' && (
        <label className="flex items-center gap-2.5 text-sm text-[var(--krakye-text)]">
          <input
            type="checkbox"
            checked={sendInvite}
            onChange={(e) => setSendInvite(e.target.checked)}
            className="w-4 h-4 accent-[var(--krakye-purple)]"
          />
          Email them an invite to set their password
        </label>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-text)] hover:bg-gray-50 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
        >
          {saving ? 'Adding...' : 'Add Person'}
        </button>
      </div>
    </ModalFrame>
  );
}

type ModuleChoice = 'none' | ModuleAccessLevel;

function RoleEditorModal({
  role,
  modules,
  onClose,
  onSaved,
}: {
  role: AccessRole | null;
  modules: AssignableModule[];
  onClose: () => void;
  onSaved: (text: string) => Promise<void>;
}) {
  const [name, setName] = useState(role?.name ?? '');
  const [description, setDescription] = useState(role?.description ?? '');
  const [choices, setChoices] = useState<Record<string, ModuleChoice>>(() =>
    Object.fromEntries((role?.modules ?? []).map((grant) => [grant.module, grant.access])),
  );
  const [saving, setSaving] = useState(false);

  // Modules the school uses first; the rest stay pickable for when they are switched on.
  const ordered = useMemo(
    () => [...modules].sort((a, b) => Number(b.enabled) - Number(a.enabled)),
    [modules],
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token) return;
    const grants = Object.entries(choices)
      .filter((entry): entry is [string, ModuleAccessLevel] => entry[1] !== 'none')
      .map(([module, access]) => ({ module, access }));
    if (grants.length === 0) {
      toast.error('Give the role at least one module.');
      return;
    }
    setSaving(true);
    const payload = { name: name.trim(), description: description.trim() || null, modules: grants };
    try {
      if (role) {
        await updateAccessRole(token, role.id, payload);
        await onSaved(`${payload.name} was updated. Everyone with this role has the change.`);
      } else {
        await createAccessRole(token, payload);
        await onSaved(`${payload.name} was created.`);
      }
    } catch (err) {
      toast.error(errorText(err, 'The role could not be saved.'));
      setSaving(false);
    }
  }

  return (
    <ModalFrame title={role ? `Edit ${role.name}` : 'New Role'} onClose={onClose} onSubmit={handleSubmit}>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="block">
          <span className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5">Role Name</span>
          <input
            required
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Bursar"
            className={INPUT_CLASS}
          />
        </label>
        <label className="block">
          <span className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5">
            Description <span className="font-normal text-[var(--krakye-muted)]">(Optional)</span>
          </span>
          <input
            maxLength={200}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <div>
        <p className="text-xs font-semibold text-[var(--krakye-text)] mb-2">Modules</p>
        <ul className="divide-y divide-[var(--krakye-border)]/70 border border-[var(--krakye-border)]/70 rounded-2xl">
          {ordered.map((module) => {
            const choice = choices[module.key] ?? 'none';
            return (
              <li key={module.key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--krakye-text)]">{module.name}</p>
                  {!module.enabled && (
                    <p className="text-xs text-[var(--krakye-muted)]">Switched off for your school</p>
                  )}
                </div>
                <div className="flex gap-1 p-1 bg-gray-50 rounded-full border border-gray-100 w-fit shrink-0">
                  {(
                    [
                      { id: 'none', label: 'No Access' },
                      { id: 'view', label: 'View Only' },
                      { id: 'edit', label: 'View and Edit' },
                    ] as Array<{ id: ModuleChoice; label: string }>
                  ).map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={choice === option.id}
                      onClick={() => setChoices((prev) => ({ ...prev, [module.key]: option.id }))}
                      className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                        choice === option.id ? 'bg-purple-600 text-white shadow-sm' : 'text-gray-500 hover:text-gray-700'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
        <p className="text-xs text-[var(--krakye-muted)] mt-2">
          School settings, modules and Users &amp; Roles always stay with administrators, and billing with the school owner.
        </p>
      </div>

      <div className="flex justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-text)] hover:bg-gray-50 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
        >
          {saving ? 'Saving...' : role ? 'Save Role' : 'Create Role'}
        </button>
      </div>
    </ModalFrame>
  );
}
