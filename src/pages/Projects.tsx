import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarClock, CheckCircle2, Euro, Plus, Trash2 } from 'lucide-react';
import { useData } from '@/api/DataProviderContext';
import { useI18n } from '@/i18n/I18nProvider';
import { useAuth } from '@/auth/AuthProvider';
import { euros, formatDate, cn } from '@/lib/utils';
import { can } from '@/lib/rbac';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Input, Select, Field, Textarea } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import type { Project, ProjectStatus } from '@/types';

const COLUMNS: { status: ProjectStatus; labelKey: 'proj.todo' | 'proj.in_progress' | 'proj.validation' | 'proj.done' }[] = [
  { status: 'todo', labelKey: 'proj.todo' },
  { status: 'in_progress', labelKey: 'proj.in_progress' },
  { status: 'validation', labelKey: 'proj.validation' },
  { status: 'done', labelKey: 'proj.done' },
];

export default function Projects() {
  const { t } = useI18n();
  const { session } = useAuth();
  const data = useData();
  const [sp, setSp] = useSearchParams();
  const focus = sp.get('focus');

  const [projects, setProjects] = useState<Project[] | null>(null);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Project | null>(null);

  const load = useCallback(() => {
    void data.listProjects().then(setProjects);
  }, [data]);

  useEffect(load, [load]);

  const canEdit = can(session?.user, 'project.update');

  const move = async (p: Project, status: ProjectStatus) => {
    await data.setProjectStatus(p.id, status);
    load();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('proj.title')}</h1>
          <p className="text-sm text-muted-foreground">Drag-free status moves · progress auto-recalculates from tasks</p>
        </div>
        {can(session?.user, 'project.create') && (
          <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> {t('proj.new')}</Button>
        )}
      </div>

      {!projects && <Skeleton className="h-96 w-full" />}

      {projects && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((col) => {
            const items = projects.filter((p) => p.status === col.status);
            return (
              <div key={col.status} className="rounded-xl border border-border/70 bg-card/40 p-2">
                <div className="mb-2 flex items-center justify-between px-1.5 py-1">
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <span className={cn('h-2 w-2 rounded-full',
                      col.status === 'todo' ? 'bg-muted-foreground/50' :
                      col.status === 'in_progress' ? 'bg-gold' :
                      col.status === 'validation' ? 'bg-warning' : 'bg-success')} />
                    {t(col.labelKey)}
                  </h2>
                  <Badge tone="muted">{items.length}</Badge>
                </div>
                <div className="space-y-2">
                  {items.length === 0 && (
                    <p className="px-1 py-6 text-center text-xs text-muted-foreground">{t('common.empty')}</p>
                  )}
                  {items.map((p) => (
                    <ProjectCard
                      key={p.id}
                      project={p}
                      selected={focus === p.id}
                      canEdit={canEdit}
                      onOpen={() => setSelected(p)}
                      onMove={(s) => void move(p, s)}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <NewProjectDialog open={open} onClose={() => setOpen(false)} onCreated={load} />
      {selected && (
        <ProjectDrawer
          project={selected}
          onClose={() => setSelected(null)}
          onChanged={load}
        />
      )}
    </div>
  );
}

function ProjectCard({ project: p, selected, canEdit, onOpen, onMove }: {
  project: Project;
  selected: boolean;
  canEdit: boolean;
  onOpen: () => void;
  onMove: (s: ProjectStatus) => void;
}) {
  const { t } = useI18n();
  const over = p.budgetCents > 0 && p.spentCents > p.budgetCents;
  const overdue = p.dueDate && p.status !== 'done' && new Date(p.dueDate).getTime() < Date.now();

  return (
    <div
      className={cn(
        'rounded-xl border bg-card p-3 transition-all hover:-translate-y-0.5 hover:border-gold/40 hover:shadow-soft',
        selected && 'gold-ring',
        overdue && 'border-danger/50',
      )}
    >
      <button className="w-full text-left" onClick={onOpen}>
        <p className="text-sm font-medium leading-snug">{p.title}</p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <Badge tone={over ? 'danger' : 'muted'}>{euros(p.spentCents)} / {euros(p.budgetCents)}</Badge>
          {overdue && <Badge tone="danger"><CalendarClock className="h-3 w-3" /> overdue</Badge>}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-gold transition-all" style={{ width: `${p.progressPct}%` }} />
          </div>
          <span className="text-xs text-muted-foreground">{p.progressPct}%</span>
        </div>
      </button>
      {canEdit && (
        <div className="mt-2 flex gap-1">
          {COLUMNS.filter((c) => c.status !== p.status).map((c) => (
            <button
              key={c.status}
              onClick={() => onMove(c.status)}
              className="rounded px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-muted hover:text-foreground"
              title={t(c.labelKey)}
            >
              → {t(c.labelKey)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ProjectDrawer({ project: p, onClose, onChanged }: { project: Project; onClose: () => void; onChanged: () => void }) {
  const { t } = useI18n();
  const data = useData();
  const { session } = useAuth();
  const [tasks, setTasks] = useState<Awaited<ReturnType<typeof data.listTasks>>>([]);
  const [newTask, setNewTask] = useState('');

  useEffect(() => {
    void data.listTasks(p.id).then(setTasks);
  }, [data, p.id]);

  const addTask = async () => {
    const title = newTask.trim();
    if (!title) return;
    const task = await data.createTask(p.id, title);
    setTasks((prev) => [...prev, task]);
    setNewTask('');
    onChanged();
  };

  const toggle = async (taskId: string) => {
    await data.toggleTask(taskId);
    setTasks(await data.listTasks(p.id));
    onChanged();
  };

  return (
    <Dialog open onClose={onClose} title={p.title}>
      <div className="space-y-4">
        {p.description && <p className="text-sm text-muted-foreground">{p.description}</p>}

        <div className="grid grid-cols-3 gap-3 text-sm">
          <div className="rounded-md border border-border p-3">
            <p className="text-xs text-muted-foreground">{t('proj.budget')}</p>
            <p className="font-semibold">{euros(p.budgetCents)}</p>
          </div>
          <div className="rounded-md border border-border p-3">
            <p className="text-xs text-muted-foreground">{t('proj.spent')}</p>
            <p className={cn('font-semibold', p.spentCents > p.budgetCents && 'text-danger')}>{euros(p.spentCents)}</p>
          </div>
          <div className="rounded-md border border-border p-3">
            <p className="text-xs text-muted-foreground">{t('proj.progress')}</p>
            <p className="font-semibold">{p.progressPct}%</p>
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium">{t('proj.tasks')}</p>
          <div className="space-y-1.5">
            {tasks.map((task) => (
              <button
                key={task.id}
                onClick={() => can(session?.user, 'task.update') && void toggle(task.id)}
                className="flex w-full items-center gap-2 rounded-md border border-border p-2 text-left text-sm hover:border-gold/40 disabled:opacity-60"
                disabled={!can(session?.user, 'task.update')}
              >
                <CheckCircle2 className={cn('h-4 w-4 shrink-0', task.done ? 'text-success' : 'text-muted-foreground/40')} />
                <span className={cn('flex-1', task.done && 'text-muted-foreground line-through')}>{task.title}</span>
              </button>
            ))}
          </div>
          {can(session?.user, 'task.create') && (
            <div className="mt-2 flex gap-2">
              <Input
                value={newTask}
                onChange={(e) => setNewTask(e.target.value)}
                placeholder="+ tâche"
                onKeyDown={(e) => e.key === 'Enter' && void addTask()}
              />
              <Button size="icon" onClick={() => void addTask()} aria-label="Add task"><Plus className="h-4 w-4" /></Button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Euro className="h-3 w-3" />
          {t('proj.due')}: {formatDate(p.dueDate)} · {t('proj.partners')}: {p.partnerIds.length}
        </div>
      </div>
    </Dialog>
  );
}

function NewProjectDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const { t } = useI18n();
  const data = useData();
  const [busy, setBusy] = useState(false);
  const [props, setProps] = useState<{ id: string; name: string }[]>([]);
  const [users, setUsers] = useState<{ id: string; fullName: string; role: string }[]>([]);
  const [form, setForm] = useState({ propertyId: '', title: '', description: '', budget: '', dueDate: '', partnerId: '' });

  useEffect(() => {
    void data.listProperties().then((ps) => setProps(ps.map((p) => ({ id: p.id, name: p.name }))));
    void data.listUsers().then((us) =>
      setUsers(us.filter((u) => u.role === 'partner').map((u) => ({ id: u.id, fullName: u.fullName, role: u.role }))),
    );
  }, [data]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await data.createProject({
        propertyId: form.propertyId,
        title: form.title,
        description: form.description || undefined,
        budgetCents: Math.round((Number(form.budget) || 0) * 100),
        dueDate: form.dueDate || undefined,
        partnerIds: form.partnerId ? [form.partnerId] : [],
      });
      onCreated();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title={t('proj.new')}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Propriété">
          <Select required value={form.propertyId} onChange={(e) => setForm({ ...form, propertyId: e.target.value })}>
            <option value="">—</option>
            {props.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
        <Field label="Titre">
          <Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </Field>
        <Field label="Description">
          <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Budget (€)">
            <Input type="number" min="0" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} />
          </Field>
          <Field label="Échéance">
            <Input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
          </Field>
        </div>
        <Field label="Partenaire assigné">
          <Select value={form.partnerId} onChange={(e) => setForm({ ...form, partnerId: e.target.value })}>
            <option value="">—</option>
            {users.map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
          </Select>
        </Field>
        <Button type="submit" className="w-full" disabled={busy}>{busy ? t('common.loading') : t('common.create')}</Button>
      </form>
    </Dialog>
  );
}
