<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { NSelect } from "naive-ui";
import PalmModal from "@/palm/component/palm-modal.vue";
import { formatDateTime } from "@/utils/utils";
import { cloudApi, cloudErrorMessage, type BugReportItem } from "./api";
import { useCloudSave } from "./store";

const show = defineModel<boolean>("show", { default: false });
const emit = defineEmits<{ (e: "request-login"): void }>();

const cloud = useCloudSave();
const isAdmin = computed(() => cloud.loggedIn && cloud.username === "admin");

type Tab = "submit" | "manage";
const tab = ref<Tab>("submit");

const PAGE_OPTIONS = [
	{ label: "游戏广场", path: "/" },
	{ label: "我的", path: "/me" },
	{ label: "习惯", path: "/habit" },
	{ label: "棕榈岛", path: "/palm" },
	{ label: "弑君", path: "/regicide" },
	{ label: "无限都市", path: "/sprawl" },
	{ label: "薄荷工厂", path: "/mintworks" },
	{ label: "20 强", path: "/strong" },
	{ label: "铁盔", path: "/ironhelm" },
	{ label: "漫威群英传", path: "/marvel" },
	{ label: "抵抗！", path: "/resist" },
	{ label: "MK", path: "/mk" },
];

const extraPages = ref<{ label: string; path: string }[]>([]);
const pageOptions = computed(() =>
	[...PAGE_OPTIONS, ...extraPages.value].map((item) => ({
		label: `${item.label}（${item.path}）`,
		value: item.path,
	})),
);

const title = ref("");
const content = ref("");
const page = ref("");
const titleError = ref("");
const contentError = ref("");
const pending = ref(false);
const message = ref<string | null>(null);
const messageTone = ref<"error" | "ok">("error");

const bugs = ref<BugReportItem[]>([]);
const loading = ref(false);
const confirmClear = ref(false);

function sayError(err: unknown) {
	messageTone.value = "error";
	message.value = cloudErrorMessage(err);
}

function sayOk(text: string) {
	messageTone.value = "ok";
	message.value = text;
}

function currentPage() {
	const path = typeof window !== "undefined" ? window.location.pathname : "/";
	if (
		![...PAGE_OPTIONS, ...extraPages.value].some((item) => item.path === path)
	) {
		extraPages.value.push({ label: path, path });
	}
	return path;
}

function prime() {
	tab.value = isAdmin.value ? "manage" : "submit";
	title.value = "";
	content.value = "";
	titleError.value = "";
	contentError.value = "";
	page.value = currentPage();
	confirmClear.value = false;
	message.value = null;
	if (isAdmin.value) void loadBugs();
}

watch(title, () => (titleError.value = ""));
watch(content, () => (contentError.value = ""));

watch(show, (value) => {
	if (value) prime();
});

watch(tab, (value) => {
	message.value = null;
	confirmClear.value = false;
	if (value === "manage" && isAdmin.value) void loadBugs();
});

async function submitBug() {
	if (pending.value || !cloud.loggedIn) return;
	const t = title.value.trim();
	const c = content.value.trim();
	titleError.value = t ? "" : "请填写问题标题";
	contentError.value = c ? "" : "请填写详细描述";
	if (!t || !c) {
		sayError("请补全未填写的必填项");
		return;
	}
	pending.value = true;
	message.value = null;
	try {
		await cloudApi.submitBug(
			cloud.username,
			cloud.password,
			t,
			c,
			page.value || undefined,
		);
		title.value = "";
		content.value = "";
		titleError.value = "";
		contentError.value = "";
		sayOk("Bug 反馈已提交，感谢反馈");
	} catch (err) {
		sayError(err);
	} finally {
		pending.value = false;
	}
}

async function loadBugs() {
	if (!isAdmin.value) return;
	loading.value = true;
	message.value = null;
	try {
		const res = await cloudApi.listBugs(cloud.username, cloud.password);
		bugs.value = res.items;
	} catch (err) {
		sayError(err);
	} finally {
		loading.value = false;
	}
}

async function clearAll() {
	if (pending.value || !isAdmin.value) return;
	confirmClear.value = false;
	pending.value = true;
	try {
		const res = await cloudApi.clearBugs(cloud.username, cloud.password);
		sayOk(`已清除 ${res.cleared} 条 Bug 反馈`);
		await loadBugs();
	} catch (err) {
		sayError(err);
	} finally {
		pending.value = false;
	}
}

async function removeBug(id: number) {
	if (pending.value || !isAdmin.value) return;
	pending.value = true;
	try {
		await cloudApi.deleteBug(cloud.username, cloud.password, id);
		bugs.value = bugs.value.filter((item) => item.id !== id);
		sayOk("已删除该条反馈");
	} catch (err) {
		sayError(err);
	} finally {
		pending.value = false;
	}
}

function goLogin() {
	show.value = false;
	emit("request-login");
}

const fieldClass =
	"mt-1 w-full rounded-xl border border-line bg-white/[0.04] px-3 py-2 text-[calc(13px*var(--ui-small-fs))] text-bone/90 transition-colors placeholder:text-bone/25 focus:border-brass-300/55 focus:outline-none focus:ring-2 focus:ring-brass-300/15";
</script>

<template>
	<PalmModal
		v-model:show="show"
		title="Bug 反馈"
		subtitle="登录后即可提交问题；管理员账号 admin 可查看并清除全部反馈。"
		max-width="620px">
		<div class="space-y-3">
			<!-- 未登录 -->
			<div
				v-if="!cloud.loggedIn"
				class="rounded-2xl border border-line bg-white/[0.03] px-3 py-4 text-center">
				<p
					class="text-[calc(13px*var(--ui-small-fs))] leading-6 text-bone/65">
					只有登录用户才能提交 Bug 反馈，请先登录账号。
				</p>
				<button
					type="button"
					class="press mt-3 cursor-pointer rounded-full px-5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] font-semibold text-[#14110a] shadow-[0_12px_28px_-14px_rgba(220,181,107,0.8)] hover:brightness-105 focus-visible:ring-2 focus-visible:ring-brass-200 focus-visible:outline-none"
					style="background: #dcb56b"
					@click="goLogin">
					去登录
				</button>
			</div>

			<!-- 已登录 -->
			<template v-else>
				<div class="flex items-center gap-1.5">
					<button
						v-if="isAdmin"
						type="button"
						class="press cursor-pointer rounded-full px-3.5 py-1 text-[calc(12.5px*var(--ui-small-fs))] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none"
						:class="
							tab === 'manage'
								? 'bg-brass-300/[0.14] text-brass-100 ring-1 ring-brass-300/30 ring-inset'
								: 'text-bone/40 hover:text-bone/75'
						"
						@click="tab = 'manage'">
						反馈管理
					</button>
					<button
						type="button"
						class="press cursor-pointer rounded-full px-3.5 py-1 text-[calc(12.5px*var(--ui-small-fs))] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none"
						:class="
							tab === 'submit'
								? 'bg-brass-300/[0.14] text-brass-100 ring-1 ring-brass-300/30 ring-inset'
								: 'text-bone/40 hover:text-bone/75'
						"
						@click="tab = 'submit'">
						提交反馈
					</button>
					<span
						class="ml-auto text-[calc(11.5px*var(--ui-small-fs))] text-bone/35">
						{{ cloud.username }}
					</span>
				</div>

				<!-- 提交表单 -->
				<div v-if="tab === 'submit'" class="space-y-3">
					<label class="block">
						<span
							class="text-[calc(12px*var(--ui-small-fs))] text-bone/50">
							发生页面
						</span>
						<n-select
							v-model:value="page"
							class="mt-1"
							size="small"
							:options="pageOptions"
							placeholder="请选择发生页面"
							style="font-size: calc(13px * var(--ui-small-fs))" />
					</label>

					<label class="block">
						<span
							class="text-[calc(12px*var(--ui-small-fs))] text-bone/50">
							问题标题
						</span>
						<input
							v-model="title"
							type="text"
							maxlength="120"
							placeholder="请填写问题标题，一句话概括遇到的问题"
							:class="fieldClass"
							@keyup.enter="submitBug" />
						<p
							v-if="titleError"
							class="mt-1 text-[calc(11.5px*var(--ui-small-fs))] text-rose-200/85">
							{{ titleError }}
						</p>
					</label>

					<label class="block">
						<span
							class="text-[calc(12px*var(--ui-small-fs))] text-bone/50">
							详细描述
						</span>
						<textarea
							v-model="content"
							rows="5"
							maxlength="4000"
							placeholder="请填写详细描述：复现步骤、期望结果、实际结果…"
							:class="`${fieldClass} resize-y leading-6`" />
						<p
							v-if="contentError"
							class="mt-1 text-[calc(11.5px*var(--ui-small-fs))] text-rose-200/85">
							{{ contentError }}
						</p>
					</label>

					<div class="flex items-center justify-end gap-2">
						<button
							type="button"
							class="press cursor-pointer rounded-full px-5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] font-semibold text-[#14110a] shadow-[0_12px_28px_-14px_rgba(220,181,107,0.8)] hover:brightness-105 focus-visible:ring-2 focus-visible:ring-brass-200 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
							style="background: #dcb56b"
							:disabled="pending"
							@click="submitBug">
							{{ pending ? "提交中…" : "提交 Bug" }}
						</button>
					</div>
				</div>

				<!-- 管理员：查看与清除 -->
				<div v-else class="space-y-3">
					<div class="flex items-center justify-between gap-2">
						<p
							class="text-[calc(12px*var(--ui-small-fs))] text-bone/45">
							共 {{ bugs.length }} 条反馈
						</p>
						<div class="flex items-center gap-2">
							<button
								type="button"
								class="press cursor-pointer rounded-full border border-line px-3 py-1 text-[calc(12px*var(--ui-small-fs))] text-bone/60 hover:border-line-strong hover:text-bone disabled:opacity-40"
								:disabled="loading || pending"
								@click="loadBugs">
								刷新
							</button>
							<button
								v-if="bugs.length"
								type="button"
								class="press cursor-pointer rounded-full border border-rose-400/40 px-3 py-1 text-[calc(12px*var(--ui-small-fs))] text-rose-200 hover:bg-rose-400/10 disabled:opacity-40"
								:disabled="loading || pending"
								@click="confirmClear = true">
								清除全部
							</button>
						</div>
					</div>

					<div
						v-if="confirmClear"
						class="rounded-2xl border border-rose-400/35 bg-rose-400/[0.08] px-3 py-2.5">
						<p
							class="text-[calc(12px*var(--ui-small-fs))] leading-5 text-rose-100/85">
							确定清除全部 {{ bugs.length }} 条 Bug
							反馈？清除后不可恢复。
						</p>
						<div class="mt-2 flex items-center justify-end gap-2">
							<button
								type="button"
								class="cursor-pointer rounded-full border border-line-strong px-3 py-1 text-[calc(12px*var(--ui-small-fs))] text-bone/60 hover:text-bone"
								@click="confirmClear = false">
								取消
							</button>
							<button
								type="button"
								class="press cursor-pointer rounded-full bg-rose-400 px-3 py-1 text-[calc(12px*var(--ui-small-fs))] font-semibold text-rose-950 hover:opacity-90"
								@click="clearAll">
								确认清除
							</button>
						</div>
					</div>

					<p
						v-if="loading"
						class="py-6 text-center text-[calc(12px*var(--ui-small-fs))] text-bone/40">
						正在加载 Bug 反馈…
					</p>
					<div
						v-else-if="!bugs.length"
						class="py-6 text-center text-[calc(12px*var(--ui-small-fs))] leading-6 text-bone/40">
						<p>暂无 Bug 反馈</p>
						<p class="mt-1">登录用户提交的问题会显示在这里。</p>
					</div>

					<div
						v-else
						class="max-h-[52vh] space-y-2 overflow-y-auto pr-1">
						<div
							v-for="item in bugs"
							:key="item.id"
							class="rounded-2xl border border-line bg-white/[0.03] px-3 py-2.5">
							<div class="flex items-start justify-between gap-2">
								<div class="min-w-0">
									<p
										class="truncate text-[calc(13px*var(--ui-small-fs))] font-medium text-bone/90">
										#{{ item.id }} {{ item.title || "无标题" }}
									</p>
									<p
										class="mt-0.5 text-[calc(11px*var(--ui-small-fs))] leading-5 text-bone/40">
										{{ item.username || "未知用户" }} ·
										{{ formatDateTime(item.createdAt) }} ·
										{{ item.page || "未记录页面" }}
									</p>
								</div>
								<button
									type="button"
									class="press shrink-0 cursor-pointer rounded-full border border-line px-2.5 py-0.5 text-[calc(11.5px*var(--ui-small-fs))] text-bone/50 hover:border-rose-400/40 hover:text-rose-200 disabled:opacity-40"
									:disabled="pending"
									@click="removeBug(item.id)">
									删除
								</button>
							</div>
							<p
								class="mt-2 whitespace-pre-wrap break-words text-[calc(12px*var(--ui-small-fs))] leading-6 text-bone/70">
								{{ item.content || "无详细描述" }}
							</p>
						</div>
					</div>
				</div>

				<p
					v-if="message"
					class="rounded-xl border px-3 py-2 text-[calc(12px*var(--ui-small-fs))] leading-5"
					:class="
						messageTone === 'error'
							? 'border-rose-400/35 bg-rose-400/[0.08] text-rose-100/85'
							: 'border-emerald-400/35 bg-emerald-400/[0.08] text-emerald-100/85'
					">
					{{ message }}
				</p>
			</template>
		</div>
	</PalmModal>
</template>
