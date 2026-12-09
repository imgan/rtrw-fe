<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { ArrowDown, ArrowRight, ArrowUp, ListChecks, Pencil, Plus, Trash2, X } from '@lucide/vue';
import BaseModal from '@/components/BaseModal.vue';
import ConfirmDialog from '@/components/ConfirmDialog.vue';
import { letterTypesApi } from '@/services/layanan';
import { errorMessage, fieldErrors } from '@/services/api';
import { useToast } from '@/composables/useToast';

const toast = useToast();

const rows = ref([]);
const roles = ref([]);
const loading = ref(false);
const editing = ref(null);
const deleting = ref(null);
const saving = ref(false);
const errors = ref({});
const form = reactive({ nama: '', deskripsi: '', wajib_data_pemohon: true, is_active: true, approvers: [] });
const addRole = ref('');

const roleName = (id) => roles.value.find((r) => r.id === id)?.nama || '—';
const availableRoles = computed(() => roles.value.filter((r) => !form.approvers.includes(r.id)));

async function load() {
  loading.value = true;
  try {
    [rows.value, roles.value] = await Promise.all([letterTypesApi.list().then((r) => r.data), letterTypesApi.roles()]);
  } catch (err) {
    toast.error(errorMessage(err));
  } finally {
    loading.value = false;
  }
}

function open(item = {}) {
  Object.assign(form, {
    nama: item.nama || '',
    deskripsi: item.deskripsi || '',
    wajib_data_pemohon: item.wajib_data_pemohon ?? true,
    is_active: item.is_active ?? true,
    approvers: (item.approvers || []).map((s) => s.role_id),
  });
  addRole.value = '';
  errors.value = {};
  editing.value = item;
}

function pushApprover() {
  if (!addRole.value) return;
  form.approvers.push(addRole.value);
  addRole.value = '';
}
function move(i, delta) {
  const list = form.approvers;
  [list[i], list[i + delta]] = [list[i + delta], list[i]];
}

async function save() {
  saving.value = true;
  errors.value = {};
  try {
    const res = editing.value.id ? await letterTypesApi.update(editing.value.id, form) : await letterTypesApi.create(form);
    toast.success(res.message);
    editing.value = null;
    load();
  } catch (err) {
    errors.value = fieldErrors(err);
    toast.error(errorMessage(err));
  } finally {
    saving.value = false;
  }
}

async function remove(id) {
  const res = await letterTypesApi.remove(id);
  toast.success(res.message);
  load();
}

onMounted(load);
</script>

<template>
  <div class="card">
    <div class="cms-toolbar">
      <div class="cms-toolbar__title">
        <div class="cms-icon"><ListChecks :size="20" /></div>
        <div>
          <h2>Jenis Surat &amp; Alur ACC</h2>
          <p>Atur jenis surat yang bisa diajukan warga dan siapa saja yang meng-ACC, berurutan. Perubahan alur berlaku untuk pengajuan berikutnya.</p>
        </div>
      </div>
      <button class="btn btn--primary" @click="open()"><Plus :size="18" /> Tambah Jenis Surat</button>
    </div>

    <div class="cms-table-wrap">
      <table class="cms-table">
        <thead>
          <tr><th>Jenis Surat</th><th>Alur ACC</th><th>Data Pemohon</th><th>Dipakai</th><th>Status</th><th class="right">Aksi</th></tr>
        </thead>
        <tbody>
          <tr v-if="loading"><td colspan="6" class="empty">Memuat data…</td></tr>
          <tr v-else-if="!rows.length"><td colspan="6" class="empty">Belum ada jenis surat.</td></tr>
          <template v-else>
            <tr v-for="t in rows" :key="t.id">
              <td><strong>{{ t.nama }}</strong><small v-if="t.deskripsi">{{ t.deskripsi }}</small></td>
              <td>
                <div class="flow">
                  <template v-for="(s, i) in t.approvers" :key="s.urutan">
                    <ArrowRight v-if="i" :size="12" />
                    <span class="flow__step">{{ s.urutan }}. {{ s.role_nama }}</span>
                  </template>
                  <span v-if="!t.approvers.length" class="badge badge--red">Belum diatur</span>
                </div>
              </td>
              <td><span class="badge" :class="t.wajib_data_pemohon ? 'badge--green' : 'badge--gray'">{{ t.wajib_data_pemohon ? 'Wajib' : 'Opsional' }}</span></td>
              <td class="nowrap">{{ t.jumlah_surat }} surat</td>
              <td><span class="badge" :class="t.is_active ? 'badge--green' : 'badge--gray'">{{ t.is_active ? 'Aktif' : 'Nonaktif' }}</span></td>
              <td class="right">
                <div class="cms-actions">
                  <button class="btn btn--icon btn--ghost" title="Ubah" @click="open(t)"><Pencil :size="15" /></button>
                  <button class="btn btn--icon btn--ghost is-danger" title="Hapus" @click="deleting = t"><Trash2 :size="15" /></button>
                </div>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
  </div>

  <BaseModal v-if="editing" :title="editing.id ? 'Ubah Jenis Surat' : 'Tambah Jenis Surat'" width="620px" @close="editing = null">
    <form id="letter-type-form" class="form-grid" novalidate @submit.prevent="save">
      <div class="field span-2">
        <label class="field__label">Nama Jenis Surat *</label>
        <input v-model="form.nama" class="input" :class="{ 'input--invalid': errors.nama }" placeholder="mis. Surat Keterangan Domisili" />
        <span v-if="errors.nama" class="field__error">{{ errors.nama }}</span>
      </div>
      <div class="field span-2">
        <label class="field__label">Keterangan</label>
        <input v-model="form.deskripsi" class="input" placeholder="mis. Lampirkan fotokopi KTP & KK" />
        <span class="field__hint">Tampil di form pengajuan warga.</span>
      </div>

      <div class="field span-2">
        <label class="field__label">Approver (urutan ACC) *</label>
        <ol v-if="form.approvers.length" class="steps">
          <li v-for="(roleId, i) in form.approvers" :key="roleId">
            <span class="steps__no">{{ i + 1 }}</span>
            <span class="steps__name">{{ roleName(roleId) }}</span>
            <button type="button" class="btn btn--icon btn--ghost" title="Naikkan" :disabled="i === 0" @click="move(i, -1)"><ArrowUp :size="14" /></button>
            <button type="button" class="btn btn--icon btn--ghost" title="Turunkan" :disabled="i === form.approvers.length - 1" @click="move(i, 1)"><ArrowDown :size="14" /></button>
            <button type="button" class="btn btn--icon btn--ghost is-danger" title="Hapus" @click="form.approvers.splice(i, 1)"><X :size="14" /></button>
          </li>
        </ol>
        <div class="add">
          <select v-model.number="addRole" class="input" :class="{ 'input--invalid': errors.approvers }">
            <option value="">— Pilih role approver —</option>
            <option v-for="r in availableRoles" :key="r.id" :value="r.id">{{ r.nama }}</option>
          </select>
          <button type="button" class="btn btn--ghost" :disabled="!addRole" @click="pushApprover"><Plus :size="16" /> Tambah</button>
        </div>
        <span v-if="errors.approvers" class="field__error">{{ errors.approvers }}</span>
        <span class="field__hint">
          Yang bisa dipilih hanya role dengan hak "ACC surat" (atur di Role &amp; Hak Akses). Nomor surat diberikan pada ACC pertama;
          stempel &amp; tanda tangan Ketua dicetak di kolom approver Ketua.
        </span>
      </div>

      <label class="check span-2"><input v-model="form.wajib_data_pemohon" type="checkbox" /> Warga wajib mengisi data pemohon (nama, NIK, No. KK, tanggal lahir, alamat)</label>
      <label class="check span-2"><input v-model="form.is_active" type="checkbox" /> Aktif (bisa dipilih saat pengajuan)</label>
    </form>
    <template #footer>
      <button class="btn btn--ghost" @click="editing = null">Batal</button>
      <button class="btn btn--primary" type="submit" form="letter-type-form" :disabled="saving"><span v-if="saving" class="spinner" /> Simpan</button>
    </template>
  </BaseModal>

  <ConfirmDialog v-if="deleting" title="Hapus Jenis Surat" :action="() => remove(deleting.id)" @close="deleting = null">
    Jenis surat <strong>{{ deleting.nama }}</strong> akan dihapus permanen.
    <template v-if="deleting.jumlah_surat"> Jenis ini sudah dipakai {{ deleting.jumlah_surat }} surat, jadi tidak bisa dihapus. Nonaktifkan saja.</template>
  </ConfirmDialog>
</template>

<style scoped>
.flow { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 12px; color: var(--subtle); }
.flow__step { padding: 2px 8px; border-radius: 999px; background: var(--primary-soft); color: var(--primary); font-weight: 600; white-space: nowrap; }
.steps { list-style: none; margin: 0 0 8px; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.steps li { display: flex; align-items: center; gap: 6px; padding: 6px 8px; border: 1px solid var(--border); border-radius: var(--radius); }
.steps__no { width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; background: var(--primary); color: #fff; font-size: 12px; font-weight: 700; }
.steps__name { flex: 1; font-weight: 600; }
.add { display: flex; gap: 8px; }
.add select { flex: 1; }
</style>
