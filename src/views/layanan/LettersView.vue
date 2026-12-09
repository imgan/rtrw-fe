<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { ArrowRight, Ban, Check, CircleCheck, Clock, FileText, Pencil, Plus, Printer, Search, Trash2 } from '@lucide/vue';
import BaseModal from '@/components/BaseModal.vue';
import ConfirmDialog from '@/components/ConfirmDialog.vue';
import DataPager from '@/components/DataPager.vue';
import WargaPicker from '@/components/WargaPicker.vue';
import { letterTypesApi, lettersApi, siteProfile } from '@/services/layanan';
import { errorMessage, fieldErrors } from '@/services/api';
import { useCrudList } from '@/composables/useCrudList';
import { useToast } from '@/composables/useToast';
import { useAuthStore } from '@/stores/auth';
import { formatDate, today } from '@/utils/format';
import { DUMMY_KETUA, escapeHtml, kopHtml, printDocument, signatureSvg, stampSvg } from '@/utils/print';

const props = defineProps({ mine: Boolean });

const auth = useAuthStore();
const toast = useToast();
const listFn = (params) => (props.mine ? lettersApi.mine(params) : lettersApi.list(params));
const { rows, meta, loading, filters, load, goTo, remove } = useCrudList({ list: listFn, remove: lettersApi.remove }, { status: '' });

const STATUS = {
  diajukan: { label: 'Diajukan', cls: 'badge--gray' },
  diproses: { label: 'Diproses', cls: 'badge--amber' },
  disetujui: { label: 'Disetujui', cls: 'badge--green' },
  ditolak: { label: 'Ditolak', cls: 'badge--red' },
};
const PEMOHON = ['pemohon_nama', 'pemohon_nik', 'pemohon_no_kk', 'pemohon_tanggal_lahir', 'pemohon_alamat'];

const types = ref([]);
const canManage = computed(() => !props.mine && auth.can('letters.manage'));
const editing = ref(null);
const deleting = ref(null);
const rejecting = ref(null);
const accing = ref(null);
const alasan = ref('');
const saving = ref(false);
const errors = ref({});
const form = reactive({});

const selectedType = computed(() => types.value.find((t) => t.id === form.letter_type_id) || null);
const wajib = computed(() => selectedType.value?.wajib_data_pemohon ?? true);

const rowNumber = (i) => (meta.value.page - 1) * meta.value.limit + i + 1;
// Alamat akun warga; blok & nomor rumah dipakai bila alamat lengkap belum diisi.
const alamatOf = (u) => u.alamat || (u.blok ? `Blok ${u.blok} No. ${u.no_rumah || '-'}` : '');
const canAcc = (l) => {
  const step = l.next_step;
  if (props.mine || !step) return false;
  return auth.isAdmin || (auth.can('letters.acc') && auth.user?.role?.id === step.role_id);
};
const canReject = (l) => !props.mine && ['diajukan', 'diproses'].includes(l.status);
const canEdit = (l) => l.status === 'diajukan' && (props.mine || canManage.value);
const canDelete = (l) => ['diajukan', 'ditolak'].includes(l.status) && (props.mine || canManage.value);

function fillPemohon(u) {
  Object.assign(form, {
    pemohon_nama: u?.nama || '',
    pemohon_nik: u?.nik || '',
    pemohon_no_kk: u?.no_kk || '',
    pemohon_tanggal_lahir: u?.tanggal_lahir?.slice(0, 10) || '',
    pemohon_alamat: u ? alamatOf(u) : '',
  });
}

function open(item = {}) {
  Object.assign(form, { user_id: '', tanggal_pengajuan: today(), letter_type_id: '', keperluan: '', tanggal_pelaksanaan: '' });
  if (item.id) {
    Object.assign(form, {
      letter_type_id: item.letter_type_id || '',
      keperluan: item.keperluan,
      tanggal_pengajuan: item.tanggal_pengajuan,
      tanggal_pelaksanaan: item.tanggal_pelaksanaan || '',
    });
    // Surat lama tanpa isian pemohon: isi dari data akun warga.
    fillPemohon({ ...item, alamat: item.pemohon_alamat || alamatOf(item) });
  } else {
    fillPemohon(props.mine || !canManage.value ? auth.user : null);
  }
  errors.value = {};
  editing.value = item;
}

// Pengurus yang mengajukan atas nama warga: data pemohon mengikuti warga yang dipilih.
const onPicked = (warga) => fillPemohon(warga || auth.user);

async function save() {
  saving.value = true;
  errors.value = {};
  try {
    const payload = {
      letter_type_id: form.letter_type_id,
      keperluan: form.keperluan,
      tanggal_pelaksanaan: form.tanggal_pelaksanaan,
      tanggal_pengajuan: form.tanggal_pengajuan,
      ...Object.fromEntries(PEMOHON.map((k) => [k, form[k]])),
    };
    if (canManage.value && !editing.value.id) payload.user_id = form.user_id;
    const res = editing.value.id ? await lettersApi.update(editing.value.id, payload) : await lettersApi.create(payload);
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

async function runAcc() {
  const res = await lettersApi.acc(accing.value.id);
  toast.success(res.message);
  load();
}

async function runReject() {
  saving.value = true;
  errors.value = {};
  try {
    const res = await lettersApi.reject(rejecting.value.id, alasan.value);
    toast.success(res.message);
    rejecting.value = null;
    alasan.value = '';
    load();
  } catch (err) {
    errors.value = fieldErrors(err);
    toast.error(errorMessage(err));
  } finally {
    saving.value = false;
  }
}

async function printLetter(l) {
  try {
    const site = await siteProfile();
    const row = (label, value) => `<tr><td class="label">${label}</td><td>: ${escapeHtml(value || '-')}</td></tr>`;
    // Stempel & tanda tangan dummy di kolom Ketua; bila alurnya tanpa Ketua, di approver terakhir.
    const steps = l.approvals || [];
    const ketuaIndex = steps.findIndex((s) => s.role_slug === 'ketua');
    const sealIndex = ketuaIndex >= 0 ? ketuaIndex : steps.length - 1;
    const sign = (s, i) => {
      const nama = i === ketuaIndex ? DUMMY_KETUA : s.approved_by_nama;
      const seal = i === sealIndex ? stampSvg(site, i === ketuaIndex ? 'KETUA RT' : 'PENGURUS') + signatureSvg(nama || '') : '';
      return `<div class="${seal ? 'sealed' : ''}"><p>${escapeHtml(s.role_nama)}</p><div class="space">${seal}</div><p><u>${escapeHtml(nama || '-')}</u></p></div>`;
    };
    printDocument(`Surat ${l.nomor_surat}`, `${kopHtml(site)}
      <h1><u>SURAT KETERANGAN</u></h1>
      <p class="center">Nomor: ${escapeHtml(l.nomor_surat)}</p>
      <p>Yang bertanda tangan di bawah ini, pengurus ${escapeHtml(site.nama)}, menerangkan bahwa:</p>
      <table class="info">
        ${row('Nama', l.nama)}${row('NIK', l.nik)}${row('No. KK', l.no_kk)}
        ${row('Tanggal Lahir', l.tanggal_lahir ? formatDate(l.tanggal_lahir) : '')}${row('Alamat', l.pemohon_alamat || alamatOf(l))}
      </table>
      <p>adalah benar warga kami. Surat ini diberikan sebagai <b>${escapeHtml(l.jenis_surat)}</b> untuk keperluan:</p>
      <p class="keperluan">${escapeHtml(l.keperluan)}</p>
      ${l.tanggal_pelaksanaan ? `<p>Tanggal pelaksanaan: ${escapeHtml(formatDate(l.tanggal_pelaksanaan))}.</p>` : ''}
      <p>Demikian surat keterangan ini dibuat untuk dipergunakan sebagaimana mestinya.</p>
      <p class="tanggal">${escapeHtml(formatDate(l.disetujui_at))}</p>
      <div class="signs">${steps.map(sign).join('')}</div>`, `
      * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .center { text-align: center; }
      table.info { margin: 10px 0 10px 20px; border-collapse: collapse; }
      table.info td { padding: 2px 6px 2px 0; vertical-align: top; }
      td.label { width: 130px; }
      .keperluan { margin-left: 20px; font-weight: bold; }
      .tanggal { text-align: right; margin-top: 24px; }
      .signs { display: flex; justify-content: space-between; gap: 12px; text-align: center; margin-top: 8px; }
      .signs > div { flex: 1; }
      .signs p { margin: 0; }
      .space { height: 96px; position: relative; }
      .sealed .stamp { position: absolute; left: 0; top: -8px; opacity: 0.8; transform: rotate(-12deg); }
      .sealed .signature { position: absolute; left: 50%; top: 18px; transform: translateX(-40%); }`);
  } catch (err) {
    toast.error(errorMessage(err));
  }
}

onMounted(async () => {
  load();
  try {
    types.value = await letterTypesApi.options();
  } catch (err) {
    toast.error(errorMessage(err));
  }
});
</script>

<template>
  <div class="card">
    <div class="cms-toolbar">
      <div class="cms-toolbar__title">
        <div class="cms-icon"><FileText :size="20" /></div>
        <div>
          <h2>{{ mine ? 'Surat Keterangan Saya' : 'Surat Keterangan' }}</h2>
          <p>ACC berurutan sesuai alur tiap jenis surat. Nomor surat diberikan pada ACC pertama.</p>
        </div>
      </div>
      <button v-if="mine || canManage" class="btn btn--primary" @click="open()"><Plus :size="18" /> Ajukan Surat</button>
    </div>
    <div class="cms-filters">
      <div class="cms-search">
        <Search :size="18" />
        <input v-model="filters.search" class="input" placeholder="Cari nomor, nama, NIK, jenis, atau keperluan…" />
      </div>
      <select v-model="filters.status" class="input">
        <option value="">Semua status</option>
        <option v-for="(s, key) in STATUS" :key="key" :value="key">{{ s.label }}</option>
      </select>
    </div>
    <div class="cms-table-wrap">
      <table class="cms-table cms-table--compact">
        <thead>
          <tr>
            <th>No</th><th>Nomor &amp; Tanggal</th><th v-if="!mine">Pemohon</th><th>Jenis &amp; Keperluan</th>
            <th>ACC</th><th>Status</th><th class="right">Aksi</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loading"><td colspan="7" class="empty">Memuat data…</td></tr>
          <tr v-else-if="!rows.length"><td colspan="7" class="empty">Belum ada permohonan surat.</td></tr>
          <template v-else>
            <tr v-for="(l, i) in rows" :key="l.id">
              <td>{{ rowNumber(i) }}</td>
              <td class="nowrap">
                {{ l.nomor_surat || '—' }}
                <small>Diajukan {{ formatDate(l.tanggal_pengajuan, 'short') }}</small>
                <small v-if="l.tanggal_pelaksanaan">Pelaksanaan {{ formatDate(l.tanggal_pelaksanaan, 'short') }}</small>
              </td>
              <td v-if="!mine"><strong>{{ l.nama }}</strong><small>{{ l.nik }}</small></td>
              <td><strong>{{ l.jenis_surat }}</strong><small>{{ l.keperluan }}</small></td>
              <td>
                <div class="acc">
                  <span
                    v-for="s in l.approvals"
                    :key="s.urutan"
                    :class="{ done: s.approved_at, current: l.next_step?.urutan === s.urutan }"
                    :title="s.approved_at ? `${s.approved_by_nama || '-'} · ${formatDate(s.approved_at, 'short')}` : 'Belum ACC'"
                  >
                    <CircleCheck v-if="s.approved_at" :size="13" /><Clock v-else :size="13" /> {{ s.role_nama }}
                  </span>
                </div>
              </td>
              <td>
                <span class="badge" :class="STATUS[l.status].cls">{{ STATUS[l.status].label }}</span>
                <small v-if="l.status === 'ditolak'">{{ l.alasan_tolak }}</small>
              </td>
              <td class="right">
                <div class="cms-actions">
                  <button v-if="canAcc(l)" class="btn btn--icon btn--ghost text-green" :title="`ACC ${l.next_step.role_nama}`" @click="accing = l"><Check :size="15" /></button>
                  <button v-if="canReject(l)" class="btn btn--icon btn--ghost is-danger" title="Tolak" @click="rejecting = l"><Ban :size="15" /></button>
                  <button v-if="l.status === 'disetujui'" class="btn btn--icon btn--ghost" title="Cetak surat" @click="printLetter(l)"><Printer :size="15" /></button>
                  <button v-if="canEdit(l)" class="btn btn--icon btn--ghost" title="Ubah" @click="open(l)"><Pencil :size="15" /></button>
                  <button v-if="canDelete(l)" class="btn btn--icon btn--ghost is-danger" title="Hapus" @click="deleting = l"><Trash2 :size="15" /></button>
                </div>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
    <DataPager v-model:limit="filters.limit" :meta="meta" @go="goTo" />
  </div>

  <BaseModal v-if="editing" :title="editing.id ? 'Ubah Permohonan' : 'Ajukan Surat Keterangan'" width="720px" @close="editing = null">
    <form id="letter-form" class="form-grid" novalidate @submit.prevent="save">
      <div v-if="canManage && !editing.id" class="field span-2">
        <label class="field__label">Pemohon</label>
        <WargaPicker v-model="form.user_id" :invalid="Boolean(errors.user_id)" @picked="onPicked" />
        <span class="field__hint">Kosongkan untuk mengajukan atas nama sendiri.</span>
      </div>
      <div class="field span-2">
        <label class="field__label">Jenis Surat *</label>
        <select v-model.number="form.letter_type_id" class="input" :class="{ 'input--invalid': errors.letter_type_id }">
          <option value="">— Pilih jenis surat —</option>
          <option v-for="t in types" :key="t.id" :value="t.id">{{ t.nama }}</option>
        </select>
        <span v-if="errors.letter_type_id" class="field__error">{{ errors.letter_type_id }}</span>
        <div v-if="selectedType" class="flow">
          <span class="flow__label">Alur ACC:</span>
          <template v-for="(s, i) in selectedType.approvers" :key="s.urutan">
            <ArrowRight v-if="i" :size="12" />
            <span class="flow__step">{{ s.role_nama }}</span>
          </template>
          <span v-if="!selectedType.approvers.length" class="field__error">Belum diatur, hubungi pengurus.</span>
        </div>
        <span v-if="selectedType?.deskripsi" class="field__hint">{{ selectedType.deskripsi }}</span>
      </div>

      <fieldset class="span-2 pemohon">
        <legend>Data Pemohon {{ wajib ? '(wajib diisi)' : '(opsional)' }}</legend>
        <p class="field__hint">Data ini dicetak di surat. Periksa dan sesuaikan dengan KTP/KK.</p>
        <div class="form-grid">
          <div class="field span-2">
            <label class="field__label">Nama Lengkap {{ wajib ? '*' : '' }}</label>
            <input v-model="form.pemohon_nama" class="input" :class="{ 'input--invalid': errors.pemohon_nama }" />
            <span v-if="errors.pemohon_nama" class="field__error">{{ errors.pemohon_nama }}</span>
          </div>
          <div class="field">
            <label class="field__label">NIK {{ wajib ? '*' : '' }}</label>
            <input v-model="form.pemohon_nik" class="input" inputmode="numeric" maxlength="16" :class="{ 'input--invalid': errors.pemohon_nik }" />
            <span v-if="errors.pemohon_nik" class="field__error">{{ errors.pemohon_nik }}</span>
          </div>
          <div class="field">
            <label class="field__label">No. KK {{ wajib ? '*' : '' }}</label>
            <input v-model="form.pemohon_no_kk" class="input" inputmode="numeric" maxlength="16" :class="{ 'input--invalid': errors.pemohon_no_kk }" />
            <span v-if="errors.pemohon_no_kk" class="field__error">{{ errors.pemohon_no_kk }}</span>
          </div>
          <div class="field">
            <label class="field__label">Tanggal Lahir {{ wajib ? '*' : '' }}</label>
            <input v-model="form.pemohon_tanggal_lahir" type="date" class="input" :class="{ 'input--invalid': errors.pemohon_tanggal_lahir }" />
            <span v-if="errors.pemohon_tanggal_lahir" class="field__error">{{ errors.pemohon_tanggal_lahir }}</span>
          </div>
          <div class="field span-2">
            <label class="field__label">Alamat {{ wajib ? '*' : '' }}</label>
            <textarea v-model="form.pemohon_alamat" class="input" rows="2" :class="{ 'input--invalid': errors.pemohon_alamat }" />
            <span v-if="errors.pemohon_alamat" class="field__error">{{ errors.pemohon_alamat }}</span>
          </div>
        </div>
      </fieldset>

      <div class="field span-2">
        <label class="field__label">Keperluan *</label>
        <textarea v-model="form.keperluan" class="input" rows="3" :class="{ 'input--invalid': errors.keperluan }" />
        <span v-if="errors.keperluan" class="field__error">{{ errors.keperluan }}</span>
      </div>
      <div class="field">
        <label class="field__label">Tanggal Pengajuan</label>
        <input v-model="form.tanggal_pengajuan" type="date" class="input" :disabled="Boolean(editing.id) || !canManage" />
      </div>
      <div class="field">
        <label class="field__label">Tanggal Pelaksanaan</label>
        <input v-model="form.tanggal_pelaksanaan" type="date" class="input" />
      </div>
    </form>
    <template #footer>
      <button class="btn btn--ghost" @click="editing = null">Batal</button>
      <button class="btn btn--primary" type="submit" form="letter-form" :disabled="saving"><span v-if="saving" class="spinner" /> Simpan</button>
    </template>
  </BaseModal>

  <BaseModal v-if="rejecting" title="Tolak Permohonan" width="480px" @close="rejecting = null">
    <div class="field">
      <label class="field__label">Alasan penolakan *</label>
      <textarea v-model="alasan" class="input" rows="3" :class="{ 'input--invalid': errors.alasan }" />
      <span v-if="errors.alasan" class="field__error">{{ errors.alasan }}</span>
    </div>
    <template #footer>
      <button class="btn btn--ghost" @click="rejecting = null">Batal</button>
      <button class="btn btn--danger" :disabled="saving" @click="runReject">Tolak Surat</button>
    </template>
  </BaseModal>

  <ConfirmDialog
    v-if="accing"
    :title="`ACC ${accing.next_step.role_nama}`"
    confirm-label="Ya, ACC"
    :danger="false"
    :action="runAcc"
    @close="accing = null"
  >
    Setujui <strong>{{ accing.jenis_surat }}</strong> untuk <strong>{{ accing.nama }}</strong>?
    <template v-if="!accing.nomor_surat"> Nomor surat akan diberikan otomatis.</template>
  </ConfirmDialog>
  <ConfirmDialog v-if="deleting" title="Hapus Permohonan" :action="() => remove(deleting.id)" @close="deleting = null">
    Permohonan <strong>{{ deleting.jenis_surat }}</strong> akan dihapus permanen.
  </ConfirmDialog>
</template>

<style scoped>
.acc { display: flex; flex-direction: column; gap: 3px; font-size: 12px; color: var(--subtle); }
.acc span { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
.acc .done { color: var(--primary); font-weight: 600; }
.acc .current { color: var(--text, inherit); font-weight: 600; }
.flow { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 6px; font-size: 12px; color: var(--subtle); }
.flow__label { font-weight: 600; }
.flow__step { padding: 2px 8px; border-radius: 999px; background: var(--primary-soft, #eef2ff); color: var(--primary); font-weight: 600; }
.pemohon { border: 1px solid var(--border, #e5e7eb); border-radius: 10px; padding: 10px 14px 14px; margin: 0; }
.pemohon legend { padding: 0 6px; font-weight: 600; font-size: 13px; }
.pemohon .field__hint { margin: 0 0 8px; }
</style>
