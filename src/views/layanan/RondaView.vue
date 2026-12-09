<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { CalendarCheck, Eye, EyeOff, Pencil, Plus, Printer, RefreshCw, Search, Trash2, UserCog, Users } from '@lucide/vue';
import BaseModal from '@/components/BaseModal.vue';
import ConfirmDialog from '@/components/ConfirmDialog.vue';
import { rondaApi, siteProfile } from '@/services/layanan';
import { errorMessage, fieldErrors } from '@/services/api';
import { useToast } from '@/composables/useToast';
import { formatMonth } from '@/utils/format';
import { DUMMY_KETUA, escapeHtml, kopHtml, printDocument, signatureSvg, stampSvg } from '@/utils/print';

const toast = useToast();

const schedules = ref([]);
const loading = ref(false);
const active = ref(null); // detail jadwal yang sedang dibuka
const candidates = ref([]);

const editing = ref(null);
const deleting = ref(null);
const nightEditing = ref(null);
const saving = ref(false);
const errors = ref({});
const form = reactive({});
const search = ref('');
const nightPick = ref([]);

/* ---------- Tanggal ---------- */
const parse = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const hariTanggal = (s) => parse(s).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const periodeLabel = (s) => `${formatMonth(s.tanggal_mulai.slice(0, 7))} – ${formatMonth(s.tanggal_selesai.slice(0, 7))}`;
function countSaturdays(bulanMulai, bulanSelesai) {
  if (!bulanMulai || !bulanSelesai || bulanSelesai < bulanMulai) return 0;
  const d = parse(`${bulanMulai}-01`);
  const [y, m] = bulanSelesai.split('-').map(Number);
  const end = new Date(y, m, 0);
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7));
  let n = 0;
  for (; d <= end; d.setDate(d.getDate() + 7)) n++;
  return n;
}
const umur = (tgl) => {
  if (!tgl) return null;
  const lahir = parse(tgl.slice(0, 10));
  const now = new Date();
  return now.getFullYear() - lahir.getFullYear() - (now < new Date(now.getFullYear(), lahir.getMonth(), lahir.getDate()) ? 1 : 0);
};
const rumah = (u) => (u.blok ? `Blok ${u.blok}${u.no_rumah ? `/${u.no_rumah}` : ''}` : '');

/* ---------- Data ---------- */
async function load() {
  loading.value = true;
  try {
    schedules.value = await rondaApi.list();
  } catch (err) {
    toast.error(errorMessage(err));
  } finally {
    loading.value = false;
  }
}
async function loadCandidates() {
  if (!candidates.value.length) candidates.value = await rondaApi.candidates();
}
// Klik lagi pada jadwal yang sedang terbuka = tutup card detail.
async function view(s) {
  if (active.value?.id === s.id) {
    active.value = null;
    return;
  }
  try {
    active.value = await rondaApi.detail(s.id);
  } catch (err) {
    toast.error(errorMessage(err));
  }
}

/* ---------- Form jadwal ---------- */
const filteredCandidates = computed(() => {
  const q = search.value.trim().toLowerCase();
  return candidates.value.filter((c) => !q || `${c.nama} ${c.nik} ${rumah(c)}`.toLowerCase().includes(q));
});
const totalMalam = computed(() => countSaturdays(form.bulan_mulai, form.bulan_selesai));
// Tiap warga jaga sekali per jadwal: malam terisi sampai peserta habis, sisanya kosong.
const estimasi = computed(() => {
  const peserta = form.peserta?.length || 0;
  const perMalam = Math.max(1, form.orang_per_malam || 1);
  const terisi = Math.min(totalMalam.value, Math.ceil(peserta / perMalam));
  return {
    terisi,
    kosong: totalMalam.value - terisi,
    tidakKebagian: Math.max(0, peserta - totalMalam.value * perMalam),
  };
});

// Tanggal jaga tiap warga di jadwal yang sedang dibuka.
const jagaOf = computed(() => {
  const map = {};
  for (const n of active.value?.nights || []) for (const p of n.petugas) map[p.id] = n.tanggal;
  return map;
});
const takenElsewhere = (userId) => {
  const tgl = jagaOf.value[userId];
  return tgl && tgl !== nightEditing.value?.tanggal ? tgl : null;
};
const shortDate = (s) => parse(s).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });

async function open(item = null) {
  try {
    await loadCandidates();
    const detail = item ? await rondaApi.detail(item.id) : null;
    const year = new Date().getFullYear();
    Object.assign(form, {
      nama: detail?.nama || `Jadwal Ronda ${year}`,
      bulan_mulai: detail?.tanggal_mulai.slice(0, 7) || `${year}-${String(new Date().getMonth() + 1).padStart(2, '0')}`,
      bulan_selesai: detail?.tanggal_selesai.slice(0, 7) || `${year}-12`,
      orang_per_malam: detail?.orang_per_malam || 4,
      catatan: detail?.catatan || '',
      peserta: detail ? detail.participants.map((p) => p.id) : [],
    });
    search.value = '';
    errors.value = {};
    editing.value = detail || {};
  } catch (err) {
    toast.error(errorMessage(err));
  }
}

// Urutan giliran mengikuti urutan daftar warga (blok & nomor rumah), bukan urutan klik.
const orderedPeserta = () => candidates.value.filter((c) => form.peserta.includes(c.id)).map((c) => c.id);
function selectPreset(kind) {
  if (kind === 'none') form.peserta = [];
  else if (kind === 'all') form.peserta = filteredCandidates.value.map((c) => c.id);
  else {
    form.peserta = candidates.value
      .filter((c) => c.jenis_kelamin === 'L' && (umur(c.tanggal_lahir) ?? 30) >= 17 && (umur(c.tanggal_lahir) ?? 30) <= 60)
      .map((c) => c.id);
  }
}

async function save() {
  saving.value = true;
  errors.value = {};
  try {
    const payload = { ...form, peserta: orderedPeserta() };
    const res = editing.value.id ? await rondaApi.update(editing.value.id, payload) : await rondaApi.create(payload);
    toast.success(res.message);
    editing.value = null;
    active.value = res.data;
    load();
  } catch (err) {
    errors.value = fieldErrors(err);
    toast.error(errorMessage(err));
  } finally {
    saving.value = false;
  }
}

async function remove(id) {
  const res = await rondaApi.remove(id);
  toast.success(res.message);
  if (active.value?.id === id) active.value = null;
  load();
}

/* ---------- Acak peserta ---------- */
const shuffling = ref(null);
async function runShuffle() {
  const res = await rondaApi.shuffle(shuffling.value.id);
  toast.success(res.message);
  active.value = res.data;
}

/* ---------- Ubah petugas satu malam ---------- */
async function openNight(night) {
  try {
    await loadCandidates();
    nightPick.value = night.petugas.map((p) => p.id);
    search.value = '';
    nightEditing.value = night;
  } catch (err) {
    toast.error(errorMessage(err));
  }
}
async function saveNight() {
  saving.value = true;
  try {
    const res = await rondaApi.setNight(active.value.id, nightEditing.value.tanggal, nightPick.value);
    toast.success(res.message);
    active.value = res.data;
    nightEditing.value = null;
  } catch (err) {
    toast.error(errorMessage(err));
  } finally {
    saving.value = false;
  }
}

/* ---------- Cetak ---------- */
async function printSchedule(s) {
  try {
    const [site, detail] = await Promise.all([siteProfile(), rondaApi.detail(s.id)]);
    const rows = detail.nights.map((n, i) => `<tr>
      <td class="center">${i + 1}</td>
      <td class="nowrap">${escapeHtml(hariTanggal(n.tanggal))}</td>
      <td>${n.petugas.length ? n.petugas.map((p) => `${escapeHtml(p.nama)}${rumah(p) ? ` <small>(${escapeHtml(rumah(p))})</small>` : ''}`).join('<br>') : '-'}</td>
      <td></td></tr>`).join('');
    printDocument(detail.nama, `${kopHtml(site)}
      <h1>JADWAL RONDA MALAM MINGGU</h1>
      <p class="center">${escapeHtml(detail.nama)} · Periode ${escapeHtml(periodeLabel(detail))}</p>
      <table class="data">
        <thead><tr><th style="width:36px">No</th><th style="width:190px">Hari / Tanggal</th><th>Petugas Ronda</th><th style="width:110px">Keterangan</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="4" class="center">Tidak ada jadwal</td></tr>'}</tbody>
      </table>
      <p class="note">Ronda dilaksanakan setiap malam Minggu (Sabtu malam). Petugas yang berhalangan wajib mencari pengganti
        dan melapor ke pengurus.${detail.catatan ? ` ${escapeHtml(detail.catatan)}` : ''}</p>
      <div class="sign">
        <p>Mengetahui,</p><p>Ketua RT</p>
        <div class="space">${stampSvg(site)}${signatureSvg(DUMMY_KETUA)}</div>
        <p><u>${escapeHtml(DUMMY_KETUA)}</u></p>
      </div>`, `
      * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      table.data td small { color: #444; }
      table.data tbody tr { page-break-inside: avoid; }
      .note { font-size: 10pt; margin-top: 10px; }
      .sign { width: 230px; margin: 16px 0 0 auto; text-align: center; page-break-inside: avoid; }
      .sign p { margin: 0; }
      .sign .space { height: 96px; position: relative; }
      .sign .stamp { position: absolute; left: 0; top: -8px; opacity: 0.8; transform: rotate(-12deg); }
      .sign .signature { position: absolute; left: 50%; top: 18px; transform: translateX(-40%); }`);
  } catch (err) {
    toast.error(errorMessage(err));
  }
}

onMounted(load);
</script>

<template>
  <div class="card">
    <div class="cms-toolbar">
      <div class="cms-toolbar__title">
        <div class="cms-icon"><CalendarCheck :size="20" /></div>
        <div>
          <h2>Jadwal Ronda</h2>
          <p>Ronda dilaksanakan setiap malam Minggu (Sabtu). Tiap warga hanya jaga sekali per jadwal; bila peserta habis, malam sisanya kosong.</p>
        </div>
      </div>
      <button class="btn btn--primary" @click="open()"><Plus :size="18" /> Buat Jadwal</button>
    </div>
    <div class="cms-table-wrap">
      <table class="cms-table">
        <thead>
          <tr><th>Nama Jadwal</th><th>Periode</th><th>Per Malam</th><th>Peserta</th><th>Malam Minggu</th><th class="right">Aksi</th></tr>
        </thead>
        <tbody>
          <tr v-if="loading"><td colspan="6" class="empty">Memuat data…</td></tr>
          <tr v-else-if="!schedules.length"><td colspan="6" class="empty">Belum ada jadwal ronda.</td></tr>
          <template v-else>
            <tr v-for="s in schedules" :key="s.id" :class="{ 'is-active': active?.id === s.id }">
              <td><strong>{{ s.nama }}</strong><small v-if="s.catatan">{{ s.catatan }}</small></td>
              <td class="nowrap">{{ periodeLabel(s) }}</td>
              <td>{{ s.orang_per_malam }} orang</td>
              <td>{{ s.jumlah_peserta }} warga</td>
              <td>{{ s.jumlah_malam }} malam</td>
              <td class="right">
                <div class="cms-actions">
                  <button class="btn btn--icon btn--ghost" :title="active?.id === s.id ? 'Tutup jadwal' : 'Lihat jadwal'" @click="view(s)">
                    <EyeOff v-if="active?.id === s.id" :size="15" /><Eye v-else :size="15" />
                  </button>
                  <button class="btn btn--icon btn--ghost" title="Cetak" @click="printSchedule(s)"><Printer :size="15" /></button>
                  <button class="btn btn--icon btn--ghost" title="Ubah" @click="open(s)"><Pencil :size="15" /></button>
                  <button class="btn btn--icon btn--ghost is-danger" title="Hapus" @click="deleting = s"><Trash2 :size="15" /></button>
                </div>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
  </div>

  <div v-if="active" class="card detail">
    <div class="cms-toolbar">
      <div class="cms-toolbar__title">
        <div class="cms-icon"><CalendarCheck :size="20" /></div>
        <div>
          <h2>{{ active.nama }}</h2>
          <p>{{ periodeLabel(active) }} · {{ active.orang_per_malam }} orang per malam · {{ active.participants.length }} peserta</p>
        </div>
      </div>
      <div class="detail__actions">
        <button class="btn btn--ghost" title="Acak urutan peserta" @click="shuffling = active"><RefreshCw :size="18" /> Acak Peserta</button>
        <button class="btn btn--ghost" @click="printSchedule(active)"><Printer :size="18" /> Cetak Jadwal</button>
      </div>
    </div>
    <div class="detail__grid">
      <div class="cms-table-wrap">
        <table class="cms-table cms-table--compact">
          <thead><tr><th>No</th><th>Malam Minggu</th><th>Petugas</th><th class="right">Ubah</th></tr></thead>
          <tbody>
            <tr v-for="(n, i) in active.nights" :key="n.tanggal">
              <td>{{ i + 1 }}</td>
              <td class="nowrap">{{ hariTanggal(n.tanggal) }}</td>
              <td>
                <div class="chips">
                  <span v-for="p in n.petugas" :key="p.id" class="chip">{{ p.nama }}<small v-if="rumah(p)"> · {{ rumah(p) }}</small></span>
                  <span v-if="!n.petugas.length" class="badge badge--red">Belum ada petugas</span>
                </div>
              </td>
              <td class="right">
                <button class="btn btn--icon btn--ghost" title="Ganti petugas" @click="openNight(n)"><UserCog :size="15" /></button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="recap">
        <h3><Users :size="16" /> Giliran Peserta</h3>
        <ul>
          <li v-for="p in active.participants" :key="p.id">
            <span>{{ p.nama }}<small v-if="rumah(p)"> · {{ rumah(p) }}</small></span>
            <strong v-if="jagaOf[p.id]">{{ shortDate(jagaOf[p.id]) }}</strong>
            <small v-else class="text-warn">Tidak kebagian</small>
          </li>
        </ul>
      </div>
    </div>
  </div>

  <BaseModal v-if="editing" :title="editing.id ? 'Ubah Jadwal Ronda' : 'Buat Jadwal Ronda'" width="760px" @close="editing = null">
    <form id="ronda-form" class="form-grid" novalidate @submit.prevent="save">
      <div class="field span-2">
        <label class="field__label">Nama Jadwal *</label>
        <input v-model="form.nama" class="input" :class="{ 'input--invalid': errors.nama }" />
        <span v-if="errors.nama" class="field__error">{{ errors.nama }}</span>
      </div>
      <div class="field">
        <label class="field__label">Bulan Mulai *</label>
        <input v-model="form.bulan_mulai" type="month" class="input" :class="{ 'input--invalid': errors.bulan_mulai }" />
        <span v-if="errors.bulan_mulai" class="field__error">{{ errors.bulan_mulai }}</span>
      </div>
      <div class="field">
        <label class="field__label">Bulan Selesai *</label>
        <input v-model="form.bulan_selesai" type="month" class="input" :class="{ 'input--invalid': errors.bulan_selesai }" />
        <span v-if="errors.bulan_selesai" class="field__error">{{ errors.bulan_selesai }}</span>
      </div>
      <div class="field">
        <label class="field__label">Orang per Malam *</label>
        <input v-model.number="form.orang_per_malam" type="number" min="1" max="20" class="input" :class="{ 'input--invalid': errors.orang_per_malam }" />
        <span v-if="errors.orang_per_malam" class="field__error">{{ errors.orang_per_malam }}</span>
      </div>
      <div class="field">
        <label class="field__label">Catatan</label>
        <input v-model="form.catatan" class="input" placeholder="mis. Kumpul di Pos Ronda pukul 22.00" />
      </div>

      <div class="field span-2">
        <label class="field__label">Peserta Ronda * <span class="muted">({{ form.peserta.length }} dipilih)</span></label>
        <div class="picker-tools">
          <div class="cms-search">
            <Search :size="16" />
            <input v-model="search" class="input" placeholder="Cari nama, NIK, atau blok…" />
          </div>
          <button type="button" class="btn btn--ghost btn--sm" @click="selectPreset('pria')">Laki-laki 17–60 th</button>
          <button type="button" class="btn btn--ghost btn--sm" @click="selectPreset('all')">Pilih semua</button>
          <button type="button" class="btn btn--ghost btn--sm" @click="selectPreset('none')">Kosongkan</button>
        </div>
        <div class="picker-list" :class="{ 'input--invalid': errors.peserta }">
          <label v-for="c in filteredCandidates" :key="c.id" class="picker-item">
            <input v-model="form.peserta" type="checkbox" :value="c.id" />
            <span class="picker-item__name">{{ c.nama }}</span>
            <small>{{ rumah(c) || '—' }} · {{ c.jenis_kelamin || '-' }}{{ umur(c.tanggal_lahir) !== null ? ` · ${umur(c.tanggal_lahir)} th` : '' }}</small>
          </label>
          <p v-if="!filteredCandidates.length" class="empty">Tidak ada warga yang cocok.</p>
        </div>
        <span v-if="errors.peserta" class="field__error">{{ errors.peserta }}</span>
        <span class="field__hint">
          {{ totalMalam }} malam Minggu di periode ini<template v-if="form.peserta.length">:
            <strong>{{ estimasi.terisi }} malam terisi</strong><template v-if="estimasi.kosong">, {{ estimasi.kosong }} malam kosong (peserta tidak cukup)</template><template v-if="estimasi.tidakKebagian">, {{ estimasi.tidakKebagian }} warga tidak kebagian giliran</template></template>.
          Tiap warga jaga sekali, diurutkan per blok &amp; nomor rumah agar tetangga jaga bersama.
          <strong v-if="editing.id"> Menyimpan perubahan akan menyusun ulang seluruh giliran.</strong>
        </span>
      </div>
    </form>
    <template #footer>
      <button class="btn btn--ghost" @click="editing = null">Batal</button>
      <button class="btn btn--primary" type="submit" form="ronda-form" :disabled="saving"><span v-if="saving" class="spinner" /> Simpan &amp; Susun Giliran</button>
    </template>
  </BaseModal>

  <BaseModal v-if="nightEditing" :title="`Petugas ${hariTanggal(nightEditing.tanggal)}`" width="560px" @close="nightEditing = null">
    <div class="field">
      <label class="field__label">Petugas <span class="muted">({{ nightPick.length }} dipilih, standar {{ active.orang_per_malam }})</span></label>
      <div class="cms-search">
        <Search :size="16" />
        <input v-model="search" class="input" placeholder="Cari nama, NIK, atau blok…" />
      </div>
      <div class="picker-list">
        <label v-for="c in filteredCandidates" :key="c.id" class="picker-item" :class="{ 'is-taken': takenElsewhere(c.id) }">
          <input v-model="nightPick" type="checkbox" :value="c.id" :disabled="Boolean(takenElsewhere(c.id))" />
          <span class="picker-item__name">{{ c.nama }}</span>
          <small>{{ rumah(c) || '—' }}<template v-if="takenElsewhere(c.id)"> · sudah jaga {{ shortDate(takenElsewhere(c.id)) }}</template></small>
        </label>
      </div>
      <span class="field__hint">
        Untuk mengganti petugas yang berhalangan. Warga yang sudah dapat giliran di malam lain tidak bisa dipilih
        (tiap warga jaga sekali per jadwal); kosongkan dulu di malam tersebut bila ingin memindahkannya.
      </span>
    </div>
    <template #footer>
      <button class="btn btn--ghost" @click="nightEditing = null">Batal</button>
      <button class="btn btn--primary" :disabled="saving" @click="saveNight"><span v-if="saving" class="spinner" /> Simpan</button>
    </template>
  </BaseModal>

  <ConfirmDialog v-if="shuffling" title="Acak Peserta" confirm-label="Ya, Acak" :danger="false" :action="runShuffle" @close="shuffling = null">
    Urutan peserta <strong>{{ shuffling.nama }}</strong> akan diacak dan seluruh giliran disusun ulang.
    Penggantian petugas yang dilakukan manual akan hilang.
  </ConfirmDialog>
  <ConfirmDialog v-if="deleting" title="Hapus Jadwal Ronda" :action="() => remove(deleting.id)" @close="deleting = null">
    Jadwal <strong>{{ deleting.nama }}</strong> beserta seluruh gilirannya akan dihapus permanen.
  </ConfirmDialog>
</template>

<style scoped>
.detail { margin-top: 16px; }
.detail__actions { display: flex; flex-wrap: wrap; gap: 8px; }
.detail__grid { display: grid; grid-template-columns: minmax(0, 1fr) 260px; gap: 16px; align-items: start; }
@media (max-width: 960px) { .detail__grid { grid-template-columns: 1fr; } }
.is-active td { background: var(--primary-soft); }
.chips { display: flex; flex-wrap: wrap; gap: 4px; }
.chip { padding: 2px 8px; border-radius: 999px; background: var(--surface-muted); font-size: 12px; white-space: nowrap; }
.chip small { color: var(--subtle); }
.recap { border: 1px solid var(--border); border-radius: var(--radius); padding: 12px; }
.recap h3 { display: flex; align-items: center; gap: 6px; margin: 0 0 8px; font-size: 14px; }
.recap ul { list-style: none; margin: 0; padding: 0; max-height: 480px; overflow: auto; }
.recap li { display: flex; justify-content: space-between; gap: 8px; padding: 4px 0; border-bottom: 1px dashed var(--border); font-size: 13px; }
.recap small { color: var(--subtle); }
.muted { color: var(--subtle); font-weight: 400; }
.picker-tools { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-bottom: 6px; }
.picker-tools .cms-search { flex: 1; min-width: 200px; }
.picker-list { max-height: 280px; overflow: auto; border: 1px solid var(--border); border-radius: var(--radius); padding: 4px; margin-top: 6px; }
.picker-item { display: flex; align-items: center; gap: 8px; padding: 5px 6px; border-radius: 6px; cursor: pointer; }
.picker-item:hover { background: var(--surface-muted); }
.picker-item__name { flex: 1; font-weight: 600; font-size: 13px; }
.picker-item small { color: var(--subtle); white-space: nowrap; }
.picker-item.is-taken { opacity: 0.5; cursor: not-allowed; }
.text-warn { color: var(--warning); }
</style>
