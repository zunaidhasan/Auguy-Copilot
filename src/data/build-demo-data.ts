import type {
  AppUser, Organization, Property, Project, Task, Mission, DocumentRecord,
  FinanceEntry, TimelineEvent, Report, Notification, AuditEntry, Comment,
} from '@/types';

const iso = (d: Date) => d.toISOString();
const daysAgo = (n: number) => iso(new Date(Date.now() - n * 86_400_000));
const daysAhead = (n: number) => iso(new Date(Date.now() + n * 86_400_000));
const pid = (n: number) => `prop-demo-${n}`;

export function buildDemoData() {
  const organization: Organization = { id: 'org-demo', name: 'Auguy Relais Immobilier', slug: 'auguy-relais' };

  const users: AppUser[] = [
    { id: 'user-admin', email: 'admin@auguy.be', fullName: 'Sophie Auguy', role: 'admin', organizationId: organization.id },
    { id: 'user-client', email: 'client@auguy.be', fullName: 'Mourad Benali', role: 'client', organizationId: organization.id },
    { id: 'user-client2', email: 'sarah@auguy.be', fullName: 'Sarah Peeters', role: 'client', organizationId: organization.id },
    { id: 'user-partner', email: 'partner@auguy.be', fullName: 'Jean-Luc Charlier', role: 'partner', organizationId: organization.id },
    { id: 'user-partner2', email: 'partner2@auguy.be', fullName: 'Amine Ouahbi', role: 'partner', organizationId: organization.id },
    { id: 'user-viewer', email: 'viewer@auguy.be', fullName: 'Claire Dubois', role: 'viewer', organizationId: organization.id },
  ];

  const properties: Property[] = [
    {
      id: pid(1), organizationId: organization.id, clientId: 'user-client',
      name: 'Résidence Louise — Appt 4B', address: 'Av. Louise 120', city: 'Bruxelles', postalCode: '1050', country: 'Belgique',
      type: 'apartment', surfaceM2: 86, rooms: 3, yearBuilt: 1998, currentValue: 38_500_000,
      monthlyRent: 125000, monthlyCharges: 18000, annualYieldPct: 5.2,
      pebScore: 'C', pebValidUntil: daysAhead(420), electricalCertValidUntil: daysAhead(200), insuranceValidUntil: daysAhead(310),
      rentalStatus: 'occupied', photoUrls: [], notes: 'Locataire en place depuis 3 ans, excellent payeur.', createdAt: daysAgo(400), updatedAt: daysAgo(12),
    },
    {
      id: pid(2), organizationId: organization.id, clientId: 'user-client',
      name: 'Maison Ixelles — Studio', address: 'Rue Malibran 18', city: 'Ixelles', postalCode: '1050', country: 'Belgique',
      type: 'house', surfaceM2: 42, rooms: 1, yearBuilt: 1932, currentValue: 26_800_000,
      monthlyRent: 85000, monthlyCharges: 9500, annualYieldPct: 4.6,
      pebScore: 'E', pebValidUntil: daysAhead(45), electricalCertValidUntil: daysAgo(10), insuranceValidUntil: daysAhead(280),
      rentalStatus: 'vacant', photoUrls: [], notes: 'Studio vacant — recherche nouveau locataire.', createdAt: daysAgo(380), updatedAt: daysAgo(4),
    },
    {
      id: pid(3), organizationId: organization.id, clientId: 'user-client2',
      name: 'Immeuble Namur — 2 appartements', address: 'Rue de Fer 76', city: 'Namur', postalCode: '5000', country: 'Belgique',
      type: 'building', surfaceM2: 180, rooms: 6, yearBuilt: 1975, currentValue: 52_000_000,
      monthlyRent: 210000, monthlyCharges: 32000, annualYieldPct: 6.1,
      pebScore: 'D', pebValidUntil: daysAgo(30), electricalCertValidUntil: daysAhead(150), insuranceValidUntil: daysAhead(15),
      rentalStatus: 'occupied', photoUrls: [], notes: 'Double occupation. PEB à refaire après rénovation façade.', createdAt: daysAgo(350), updatedAt: daysAgo(2),
    },
    {
      id: pid(4), organizationId: organization.id, clientId: 'user-client2',
      name: 'Commerce Gent — Retail', address: 'Veldstraat 12', city: 'Gent', postalCode: '9000', country: 'Belgique',
      type: 'commercial', surfaceM2: 120, currentValue: 64_000_000,
      monthlyRent: 295000, monthlyCharges: 41000, annualYieldPct: 5.8,
      pebScore: 'B', pebValidUntil: daysAhead(600), electricalCertValidUntil: daysAhead(95), insuranceValidUntil: daysAhead(230),
      rentalStatus: 'occupied', photoUrls: [], notes: 'Bail commercial 9 ans.', createdAt: daysAgo(300), updatedAt: daysAgo(9),
    },
    {
      id: pid(5), organizationId: organization.id, clientId: 'user-client',
      name: 'Maison Uccle — Familiale', address: 'Chaussée de Waterloo 412', city: 'Uccle', postalCode: '1180', country: 'Belgique',
      type: 'house', surfaceM2: 145, rooms: 5, yearBuilt: 1961, currentValue: 59_000_000,
      monthlyRent: 180000, monthlyCharges: 21000, annualYieldPct: 3.9,
      pebScore: 'F', pebValidUntil: daysAhead(75), electricalCertValidUntil: daysAhead(45), insuranceValidUntil: daysAhead(400),
      rentalStatus: 'works', photoUrls: [], notes: 'Rénovation énergétique en cours (chantier proj-001).', createdAt: daysAgo(280), updatedAt: daysAgo(1),
    },
  ];

  const projects: Project[] = [
    {
      id: 'proj-001', organizationId: organization.id, propertyId: pid(5),
      title: 'Rénovation énergétique Uccle', description: 'Isolation toiture, chaudière condensation, menuiseries.',
      status: 'in_progress', budgetCents: 4_500_000, spentCents: 2_850_000, progressPct: 58,
      partnerIds: ['user-partner', 'user-partner2'], dueDate: daysAhead(40), createdAt: daysAgo(60), updatedAt: daysAgo(2),
    },
    {
      id: 'proj-002', organizationId: organization.id, propertyId: pid(2),
      title: 'Rafraîchissement studio Ixelles', description: 'Peinture complète + sol stratifié.',
      status: 'validation', budgetCents: 850_000, spentCents: 790_000, progressPct: 92,
      partnerIds: ['user-partner'], dueDate: daysAhead(10), createdAt: daysAgo(45), updatedAt: daysAgo(1),
    },
    {
      id: 'proj-003', organizationId: organization.id, propertyId: pid(3),
      title: 'Rénovation façade Namur', description: 'Ravalement complet + traitement humidité.',
      status: 'todo', budgetCents: 3_200_000, spentCents: 0, progressPct: 0,
      partnerIds: ['user-partner2'], dueDate: daysAhead(90), createdAt: daysAgo(20), updatedAt: daysAgo(20),
    },
    {
      id: 'proj-004', organizationId: organization.id, propertyId: pid(1),
      title: 'Remplacement chauffe-eau Louise', description: 'Chauffe-eau thermodynamique 200L.',
      status: 'done', budgetCents: 320_000, spentCents: 310_000, progressPct: 100,
      partnerIds: ['user-partner'], dueDate: daysAgo(25), createdAt: daysAgo(80), updatedAt: daysAgo(25),
    },
    {
      id: 'proj-005', organizationId: organization.id, propertyId: pid(4),
      title: 'Mise en conformité électrique Gent', description: 'Tableau + circuits + certification.',
      status: 'in_progress', budgetCents: 480_000, spentCents: 505_000, progressPct: 70,
      partnerIds: ['user-partner2'], dueDate: daysAgo(5), createdAt: daysAgo(50), updatedAt: daysAgo(3),
    },
  ];

  const tasks: Task[] = [
    { id: 'task-001', organizationId: organization.id, projectId: 'proj-001', title: 'Commander isolation toiture', done: true, order: 1, completedAt: daysAgo(30) },
    { id: 'task-002', organizationId: organization.id, projectId: 'proj-001', title: 'Poser isolation', done: true, assigneeId: 'user-partner', order: 2, completedAt: daysAgo(12) },
    { id: 'task-003', organizationId: organization.id, projectId: 'proj-001', title: 'Remplacer chaudière', done: false, assigneeId: 'user-partner2', order: 3 },
    { id: 'task-004', organizationId: organization.id, projectId: 'proj-001', title: 'Menuiseries — devis à valider', done: false, order: 4 },
    { id: 'task-005', organizationId: organization.id, projectId: 'proj-002', title: 'Peinture séjour', done: true, assigneeId: 'user-partner', order: 1, completedAt: daysAgo(8) },
    { id: 'task-006', organizationId: organization.id, projectId: 'proj-002', title: 'Sol stratifié', done: true, assigneeId: 'user-partner', order: 2, completedAt: daysAgo(6) },
    { id: 'task-007', organizationId: organization.id, projectId: 'proj-002', title: 'Inspection finale', done: false, order: 3 },
    { id: 'task-008', organizationId: organization.id, projectId: 'proj-003', title: 'Choisir entrepreneur', done: false, order: 1 },
    { id: 'task-009', organizationId: organization.id, projectId: 'proj-003', title: 'Permis urbanisme', done: false, order: 2 },
    { id: 'task-010', organizationId: organization.id, projectId: 'proj-005', title: 'Nouveau tableau électrique', done: true, assigneeId: 'user-partner2', order: 1, completedAt: daysAgo(15) },
    { id: 'task-011', organizationId: organization.id, projectId: 'proj-005', title: 'Certification finale', done: false, assigneeId: 'user-partner2', order: 2 },
  ];

  const missions: Mission[] = [
    { id: 'miss-001', organizationId: organization.id, projectId: 'proj-001', partnerId: 'user-partner2', title: 'Remplacer chaudière — Uccle', scheduledFor: daysAgo(1), status: 'assigned', createdAt: daysAgo(2) },
    { id: 'miss-002', organizationId: organization.id, projectId: 'proj-002', partnerId: 'user-partner', title: 'Inspection finale studio Ixelles', scheduledFor: daysAhead(0), status: 'assigned', createdAt: daysAgo(3) },
    { id: 'miss-003', organizationId: organization.id, projectId: 'proj-005', partnerId: 'user-partner2', title: 'Certification électrique — Gent', scheduledFor: daysAhead(2), status: 'assigned', createdAt: daysAgo(4) },
    { id: 'miss-004', organizationId: organization.id, projectId: 'proj-001', partnerId: 'user-partner', title: 'Poser isolation toiture', scheduledFor: daysAgo(12), status: 'completed', completedAt: daysAgo(12), createdAt: daysAgo(14) },
  ];

  const documents: DocumentRecord[] = [
    {
      id: 'doc-001', organizationId: organization.id, propertyId: pid(1), projectId: 'proj-004',
      uploadedById: 'user-partner', name: 'Facture chauffe-eau Thermor.pdf', kind: 'invoice', mimeType: 'application/pdf',
      sizeBytes: 182400, url: '#', ocr: { issuer: 'Thermor BV', amountCents: 310_000, date: daysAgo(25), reference: 'TH-2025-0871' }, createdAt: daysAgo(25),
    },
    {
      id: 'doc-002', organizationId: organization.id, propertyId: pid(5),
      uploadedById: 'user-partner2', name: 'Facture isolation Rockwool.pdf', kind: 'invoice', mimeType: 'application/pdf',
      sizeBytes: 210300, url: '#', ocr: { issuer: 'Rockwool SA', amountCents: 2_850_000, date: daysAgo(12), reference: 'RW-2025-1147' }, createdAt: daysAgo(12),
    },
    {
      id: 'doc-003', organizationId: organization.id, propertyId: pid(5),
      uploadedById: 'user-admin', name: 'Contrat entreprise générale.pdf', kind: 'contract', mimeType: 'application/pdf',
      sizeBytes: 452000, url: '#', ocr: { issuer: 'RenovSud SPRL', date: daysAgo(58), reference: 'CT-2025-041' }, createdAt: daysAgo(58),
    },
    {
      id: 'doc-004', organizationId: organization.id, propertyId: pid(3),
      uploadedById: 'user-admin', name: 'Police incendie Namur.pdf', kind: 'insurance', mimeType: 'application/pdf',
      sizeBytes: 98500, url: '#', ocr: { issuer: 'AG Insurance', date: daysAgo(115), reference: 'POL-771-2' }, createdAt: daysAgo(115),
    },
    {
      id: 'doc-005', organizationId: organization.id, propertyId: pid(4),
      uploadedById: 'user-admin', name: 'Certificat PEB Gent.pdf', kind: 'certificate', mimeType: 'application/pdf',
      sizeBytes: 120000, url: '#', ocr: { issuer: 'PEB Belgium', date: daysAgo(600), reference: 'PEB-2024-556' }, createdAt: daysAgo(600),
    },
    {
      id: 'doc-006', organizationId: organization.id, propertyId: pid(2),
      uploadedById: 'user-partner', name: 'Photo chantier studio.jpg', kind: 'photo', mimeType: 'image/jpeg',
      sizeBytes: 1240000, url: '#', createdAt: daysAgo(6),
    },
    {
      id: 'doc-007', organizationId: organization.id, propertyId: pid(1),
      uploadedById: 'user-client', name: 'Quittance loyer sept.pdf', kind: 'other', mimeType: 'application/pdf',
      sizeBytes: 88000, url: '#', ocr: { issuer: 'Mourad Benali', amountCents: 125000, date: daysAgo(20), reference: 'QUIT-09' }, createdAt: daysAgo(20),
    },
  ];

  const finance: FinanceEntry[] = [
    { id: 'fin-001', organizationId: organization.id, propertyId: pid(1), type: 'income', label: 'Loyer octobre', amountCents: 125000, date: daysAgo(20), documentId: 'doc-007', createdAt: daysAgo(20) },
    { id: 'fin-002', organizationId: organization.id, propertyId: pid(1), type: 'expense', label: 'Chauffe-eau Thermor', amountCents: 310_000, date: daysAgo(25), documentId: 'doc-001', createdAt: daysAgo(25) },
    { id: 'fin-003', organizationId: organization.id, propertyId: pid(5), type: 'expense', label: 'Isolation toiture Rockwool', amountCents: 2_850_000, date: daysAgo(12), documentId: 'doc-002', createdAt: daysAgo(12) },
    { id: 'fin-004', organizationId: organization.id, propertyId: pid(5), type: 'expense', label: 'Chaudière condensation', amountCents: 340_000, date: daysAgo(9), createdAt: daysAgo(9) },
    { id: 'fin-005', organizationId: organization.id, propertyId: pid(5), type: 'expense', label: 'Chaudière condensation', amountCents: 345_000, date: daysAgo(7), createdAt: daysAgo(7) },
    { id: 'fin-006', organizationId: organization.id, propertyId: pid(5), type: 'expense', label: 'Chaudière condensation', amountCents: 620_000, date: daysAgo(3), createdAt: daysAgo(3) },
    { id: 'fin-007', organizationId: organization.id, propertyId: pid(2), type: 'expense', label: 'Peinture + sol studio', amountCents: 790_000, date: daysAgo(6), createdAt: daysAgo(6) },
    { id: 'fin-008', organizationId: organization.id, propertyId: pid(2), type: 'income', label: 'Loyer septembre', amountCents: 85000, date: daysAgo(35), createdAt: daysAgo(35) },
    { id: 'fin-009', organizationId: organization.id, propertyId: pid(3), type: 'income', label: 'Loyer octobre A', amountCents: 115000, date: daysAgo(19), createdAt: daysAgo(19) },
    { id: 'fin-010', organizationId: organization.id, propertyId: pid(3), type: 'income', label: 'Loyer octobre B', amountCents: 95000, date: daysAgo(19), createdAt: daysAgo(19) },
    { id: 'fin-011', organizationId: organization.id, propertyId: pid(4), type: 'income', label: 'Loyer commerce octobre', amountCents: 295000, date: daysAgo(18), createdAt: daysAgo(18) },
    { id: 'fin-012', organizationId: organization.id, propertyId: pid(4), type: 'expense', label: 'Tableau électrique Gent', amountCents: 505_000, date: daysAgo(3), createdAt: daysAgo(3) },
  ];

  const timeline: TimelineEvent[] = [
    { id: 'tl-001', organizationId: organization.id, propertyId: pid(5), projectId: 'proj-001', type: 'finance_added', actorId: 'user-partner2', actorName: 'Amine Ouahbi', title: 'Facture chaudière enregistrée (620 €)', createdAt: daysAgo(3) },
    { id: 'tl-002', organizationId: organization.id, propertyId: pid(2), projectId: 'proj-002', type: 'project_status_changed', actorId: 'user-admin', actorName: 'Sophie Auguy', title: 'Chantier studio → Validation', createdAt: daysAgo(1) },
    { id: 'tl-003', organizationId: organization.id, propertyId: pid(3), type: 'alert', title: 'PEB expiré sur Immeuble Namur', createdAt: daysAgo(30) },
    { id: 'tl-004', organizationId: organization.id, propertyId: pid(5), projectId: 'proj-001', type: 'mission_completed', actorId: 'user-partner', actorName: 'Jean-Luc Charlier', title: 'Isolation toiture posée — photos + commentaire vocal ajoutés', createdAt: daysAgo(12) },
    { id: 'tl-005', organizationId: organization.id, propertyId: pid(1), projectId: 'proj-004', type: 'project_status_changed', actorId: 'user-admin', actorName: 'Sophie Auguy', title: 'Chauffe-eau Louise → Terminé', createdAt: daysAgo(25) },
    { id: 'tl-006', organizationId: organization.id, propertyId: pid(4), type: 'document_added', actorId: 'user-admin', actorName: 'Sophie Auguy', title: 'Certificat PEB Gent ajouté', createdAt: daysAgo(600) },
  ];

  const reports: Report[] = [
    {
      id: 'rep-001', organizationId: organization.id, propertyId: pid(5),
      title: 'Rapport mensuel — Rénovation Uccle', periodStart: daysAgo(30), periodEnd: daysAgo(0),
      generatedById: 'user-admin', generatedAt: daysAgo(2),
      summary: 'Rénovation énergétique à 58 %. Budget consommé 63 %. Facture chaudière anormale détectée.',
      aiHighlights: [
        'Dépense chaudière 620 € = +80 % vs médiane des interventions similaires.',
        'PEB F actuel — la rénovation devrait le faire passer à C.',
        'Échéance chantier dans 40 jours, avancement 58 % → risque modéré de retard.',
      ],
      metrics: { properties: 1, activeProjects: 1, totalIncomeCents: 0, totalExpenseCents: 3_790_000, occupancyPct: 0, healthScore: 54 },
    },
  ];

  const notifications: Notification[] = [
    { id: 'notif-001', organizationId: organization.id, userId: 'user-admin', title: 'Dépense anormale', body: 'Facture chaudière 620 € = +84 % au-dessus de la médiane des chantiers comparables.', read: false, severity: 'critical', link: '/projects', createdAt: daysAgo(3) },
    { id: 'notif-002', organizationId: organization.id, userId: 'user-admin', title: 'PEB expiré', body: 'Le PEB de Immeuble Namur a expiré il y a 30 jours.', read: false, severity: 'critical', link: '/properties', createdAt: daysAgo(30) },
    { id: 'notif-003', organizationId: organization.id, userId: 'user-admin', title: 'Assurance à renouveler', body: 'Police incendie Namur expire dans 15 jours.', read: false, severity: 'warning', link: '/properties', createdAt: daysAgo(1) },
    { id: 'notif-004', organizationId: organization.id, userId: 'user-client', title: 'Rapport disponible', body: 'Le rapport mensuel Uccle est prêt à télécharger.', read: true, severity: 'info', link: '/reports', createdAt: daysAgo(2) },
    { id: 'notif-005', organizationId: organization.id, userId: 'user-partner', title: 'Nouvelle mission', body: 'Inspection finale studio Ixelles vous a été assignée.', read: false, severity: 'info', link: '/app/missions', createdAt: daysAgo(1) },
  ];

  const audit: AuditEntry[] = [
    { id: 'aud-001', organizationId: organization.id, actorId: 'user-admin', actorName: 'Sophie Auguy', action: 'login', entity: 'auth', detail: 'Connexion réussie', createdAt: daysAgo(1) },
    { id: 'aud-002', organizationId: organization.id, actorId: 'user-partner', actorName: 'Jean-Luc Charlier', action: 'create', entity: 'document', entityId: 'doc-002', detail: 'Upload facture isolation', createdAt: daysAgo(12) },
    { id: 'aud-003', organizationId: organization.id, actorId: 'user-admin', actorName: 'Sophie Auguy', action: 'update', entity: 'project', entityId: 'proj-002', detail: 'Statut → validation', createdAt: daysAgo(1) },
    { id: 'aud-004', organizationId: organization.id, actorId: 'user-admin', actorName: 'Sophie Auguy', action: 'ai_query', entity: 'ai', detail: '« Quelles sont les factures anormales ? »', createdAt: daysAgo(0) },
  ];

  const comments: Comment[] = [
    { id: 'cmt-001', organizationId: organization.id, projectId: 'proj-001', authorId: 'user-client', authorName: 'Mourad Benali', body: 'Peut-on avoir un devis détaillé pour les menuiseries avant validation ?', createdAt: daysAgo(5) },
    { id: 'cmt-002', organizationId: organization.id, projectId: 'proj-001', authorId: 'user-admin', authorName: 'Sophie Auguy', body: 'Demandé à RenovSud, réponse attendue cette semaine.', createdAt: daysAgo(4) },
    { id: 'cmt-003', organizationId: organization.id, propertyId: pid(2), authorId: 'user-client', authorName: 'Mourad Benali', body: 'Studio vacant — relancer les annonces ?', createdAt: daysAgo(6) },
  ];

  return {
    organization, users, properties, projects, tasks, missions, documents, finance, timeline, reports, notifications, audit, comments,
  };
}
