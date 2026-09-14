// Prints the demo identities and dataset summary (dev helper).
// The demo dataset lives in src/data/build-demo-data.ts and is bundled with the app.
console.log('Auguy Copilot — demo dataset\n');
console.log('Identities (password: demo)');
console.table([
  { email: 'admin@auguy.be', role: 'admin' },
  { email: 'client@auguy.be', role: 'client' },
  { email: 'partner@auguy.be', role: 'partner' },
  { email: 'viewer@auguy.be', role: 'viewer' },
]);
console.log('Run `npm run dev` and sign in. No database required in demo mode.');
