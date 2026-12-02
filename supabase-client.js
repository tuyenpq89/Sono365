/**
 * SoNo365 — Module kết nối Supabase (Auth + Realtime DB + Private Storage)
 * Nhúng CDN trong index.html:
 * <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
 */
export function createSoNoCloud(supabaseUrl, supabaseAnonKey) {
  const supabase = window.supabase.createClient(supabaseUrl, supabaseAnonKey);

  return {
    async signInWithOtp(email) {
      return supabase.auth.signInWithOtp({ email });
    },

    async getCurrentUser() {
      const { data } = await supabase.auth.getUser();
      return data?.user || null;
    },

    async fetchAllDebts() {
      const { data, error } = await supabase
        .from('debts')
        .select('*, payments(*)')
        .order('bookmarked', { ascending: false })
        .order('due_date', { ascending: true, nullsFirst: false });
      if (error) throw error;
      return data;
    },

    async upsertDebt(debt) {
      const user = await this.getCurrentUser();
      if (!user) throw new Error('Chưa đăng nhập');
      const { data, error } = await supabase
        .from('debts')
        .upsert({ ...debt, user_id: user.id })
        .select()
        .single();
      if (error) throw error;
      return data;
    },

    async uploadProofImage(file, userId, recordId) {
      const path = `${userId}/${recordId}-${Date.now()}.jpg`;
      const { error } = await supabase.storage
        .from('proof-images')
        .upload(path, file, { contentType: 'image/jpeg', upsert: false });
      if (error) throw error;
      return path;
    },

    async getProofSignedUrl(path, expiresInSec = 300) {
      if (!path) return '';
      const { data, error } = await supabase.storage
        .from('proof-images')
        .createSignedUrl(path, expiresInSec);
      if (error) throw error;
      return data.signedUrl;
    },

    subscribeRealtime(onChange) {
      return supabase
        .channel('sono365-sync')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'debts' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, onChange)
        .subscribe();
    }
  };
}
