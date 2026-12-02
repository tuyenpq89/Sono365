/** Optional client module; the main application configures its own Supabase client. */
export function createSoNoCloud(url, publishableKey) {
  const client = window.supabase.createClient(url, publishableKey);
  async function currentUser() {
    const {data, error} = await client.auth.getUser();
    if (error || !data.user) throw new Error('Chưa đăng nhập');
    return data.user;
  }
  return {
    signUp: (email, password) => client.auth.signUp({email, password, options:{emailRedirectTo:location.origin+location.pathname}}),
    signIn: (email, password) => client.auth.signInWithPassword({email, password}),
    signOut: () => client.auth.signOut(),
    getCurrentUser: currentUser,
    async fetchSnapshot() {
      const user = await currentUser();
      const {data,error} = await client.from('ledger_snapshots').select('payload,updated_at').eq('user_id',user.id).maybeSingle();
      if (error) throw error;
      return data;
    },
    async saveSnapshot(payload) {
      const user = await currentUser();
      const {error} = await client.from('ledger_snapshots').upsert({user_id:user.id,payload,updated_at:new Date().toISOString()},{onConflict:'user_id'});
      if (error) throw error;
    }
  };
}
