import { BASE_URL } from '../api';
import { getToken } from '../auth';

export interface SalesOrderInput {
  salesOrderNo: string;
  lineItemNo: number;
  soDate?: string | null;
  customer?: string | null;
  materialCode?: string | null;
  family: string;
  grade?: string | null;
  size: string;
  wpm?: number | null;
  rollMode?: string | null;
  cutLength: number;
  tons: number;
  noOfBars?: number | null;
  noOfBundles?: number | null;
  standard?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  specialInstruction?: string | null;
  billetCode?: string | null;
  productId?: string | null;
  actionFlag: 'C' | 'M' | 'D';
}

export interface RowResult {
  success: boolean;
  message: string;
  salesOrderNo: string | null;
  lineItemNo: number | null;
  productionOrderNo: string | null;
}

export interface SalesOrderRow {
  id: number;
  salesOrderNo: string;
  customer: string | null;
  lineItemNo: number;
  materialCode: string | null;
  family: string;
  grade: string | null;
  size: string;
  wpm: number | null;
  rollMode: string | null;
  cutLength: number;
  tons: number;
  status: string;
  productionOrderNo: string | null;
}

export interface ProductionOrder {
  id: number;
  sequenceNumber: number;
  status: string;
  statusCode: number;
  productionOrderNo: string;
  plannedTonnage: number;
  so: string;
  customer: string | null;
  lineItemNo: number;
  materialCode: string | null;
  family: string;
  wpm: number | null;
  rollMode: string | null;
  size: string;
  productGrade: string | null;
  cutLength: number;
  billetType: string | null;
  billetDescription: string | null;
  standard: string | null;
  specialInstruction: string | null;
  billetCode: string | null;
  plannedBars: number | null;
  plannedBundles: number | null;
  plannedBilletCount: number | null;
  startTime: string | null;
  endTime: string | null;
  rollingScheduleId: number | null;
  rollingScheduleSequence: number | null;
}

export interface ProductionOrderUpdate {
  plannedTonnage: number;
  productionOrderNo?: string | null;
  salesOrderNo?: string | null;
  lineItemNo?: number | null;
  customer?: string | null;
  materialCode?: string | null;
  family: string;
  productGrade?: string | null;
  size: string;
  wpm?: number | null;
  rollMode?: string | null;
  cutLength: number;
  standard?: string | null;
  specialInstruction?: string | null;
  billetCode?: string | null;
  noOfBars?: number | null;
  noOfBundles?: number | null;
  startTime?: string | null;
  endTime?: string | null;
}

export interface OrderLookups {
  salesOrderNos: string[];
  customers: string[];
  families: string[];
  grades: string[];
  sizes: string[];
  materialCodes: string[];
  standards: string[];
  billetCodes: string[];
  rollModes: string[];
}

export const EMPTY_LOOKUPS: OrderLookups = {
  salesOrderNos: [],
  customers: [],
  families: [],
  grades: [],
  sizes: [],
  materialCodes: [],
  standards: [],
  billetCodes: [],
  rollModes: ['M', 'A'],
};

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

function headers(json: boolean): HeadersInit {
  const value: Record<string, string> = {};
  if (json) value['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) value.Authorization = `Bearer ${token}`;
  const projectId = sessionStorage.getItem('pw_projectId');
  if (projectId) value['X-Project-Id'] = projectId;
  return value;
}

async function read<T>(res: Response): Promise<T> {
  const text = await res.text();
  const data = text ? JSON.parse(text) as T & { message?: string } : null;
  if (!res.ok && !Array.isArray(data)) {
    throw new Error(data?.message || `HTTP ${res.status}`);
  }
  return data as T;
}

export interface MasterRecord {
  id: number;
  name: string;
  code: string | null;
  wpm: number | null;
}

export type MasterKind = 'customers' | 'families' | 'grades' | 'sizes' | 'roll-modes';

export function getMasters(kind: MasterKind) {
  return fetch(`${BASE_URL}/api/order-masters/${kind}`, { headers: headers(false) }).then(res => read<MasterRecord[]>(res));
}

export function saveMaster(kind: MasterKind, body: { name: string; code?: string | null; wpm?: number | null }, id?: number) {
  return fetch(`${BASE_URL}/api/order-masters/${kind}${id ? `/${id}` : ''}`, {
    method: id ? 'PUT' : 'POST',
    headers: headers(true),
    body: JSON.stringify(body),
  }).then(res => read<MasterRecord>(res));
}

export function deleteMaster(kind: MasterKind, id: number) {
  return fetch(`${BASE_URL}/api/order-masters/${kind}/${id}`, { method: 'DELETE', headers: headers(false) }).then(res => read<{ success: boolean }>(res));
}

export function getOrderLookups() {
  return fetch(`${BASE_URL}/api/sales-orders/lookups`, { headers: headers(false) }).then(res => read<OrderLookups>(res));
}

export function getSalesOrders(search: string, page: number, pageSize: number) {
  const params = new URLSearchParams({ search, page: String(page), pageSize: String(pageSize) });
  return fetch(`${BASE_URL}/api/sales-orders?${params}`, { headers: headers(false) }).then(res => read<Page<SalesOrderRow>>(res));
}

export function postSalesOrders(body: SalesOrderInput | SalesOrderInput[]) {
  return fetch(`${BASE_URL}/api/sales-orders`, {
    method: 'POST',
    headers: headers(true),
    body: JSON.stringify(body),
  }).then(res => read<RowResult[]>(res));
}

export function uploadSalesOrders(file: File) {
  const body = new FormData();
  body.append('file', file);
  return fetch(`${BASE_URL}/api/sales-orders/upload`, {
    method: 'POST',
    headers: headers(false),
    body,
  }).then(res => read<RowResult[]>(res));
}

export function getProductionOrders(status: string, family: string, page: number, pageSize: number) {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (status) params.set('status', status);
  if (family) params.set('family', family);
  return fetch(`${BASE_URL}/api/production-orders?${params}`, { headers: headers(false) }).then(res => read<Page<ProductionOrder>>(res));
}

export function createProductionOrder(body: SalesOrderInput & { productionOrderNo?: string }) {
  return fetch(`${BASE_URL}/api/production-orders`, {
    method: 'POST',
    headers: headers(true),
    body: JSON.stringify(body),
  }).then(res => read<RowResult>(res));
}

export function updateProductionOrder(id: number, body: ProductionOrderUpdate) {
  return fetch(`${BASE_URL}/api/production-orders/${id}`, {
    method: 'PUT',
    headers: headers(true),
    body: JSON.stringify(body),
  }).then(res => read<ProductionOrder>(res));
}

export function deleteProductionOrder(id: number) {
  return fetch(`${BASE_URL}/api/production-orders/${id}`, {
    method: 'DELETE',
    headers: headers(false),
  }).then(res => read<{ success: boolean; message: string }>(res));
}

export interface RollingOrderLine {
  productionOrderNo: string;
  salesOrderNo: string;
  lineItemNo: number;
  plannedTonnage: number;
}

export interface RollingSchedule {
  id: number;
  sequenceNumber: number;
  family: string;
  productId: number | null;
  billetType: string | null;
  billetTypeId: number | null;
  billetGrade: string | null;
  recipeId: number | null;
  recipeName: string | null;
  bdmSetupSpeed: number;
  tmSetupSpeed: number;
  tonnage: number;
  plannedBilletCount: number;
  noOfPo: number;
  status: string;
  statusCode: number;
  startTime: string | null;
  endTime: string | null;
  orders: RollingOrderLine[];
}

export interface RollingRebuildResult {
  joined: number;
  created: number;
}

export function getRollingSchedules(status: string, family: string, page: number, pageSize: number) {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (status) params.set('status', status);
  if (family) params.set('family', family);
  return fetch(`${BASE_URL}/api/rolling-schedules?${params}`, { headers: headers(false) }).then(res => read<Page<RollingSchedule>>(res));
}

export interface RollingRuleDocument {
  key: string;
  name: string;
  content: { nodes: unknown[]; edges: unknown[] };
}

export function getRollingRule() {
  return fetch(`${BASE_URL}/api/rolling-schedule-rules`, { headers: headers(false) }).then(res => read<RollingRuleDocument>(res));
}

export function saveRollingRule(content: { nodes: unknown[]; edges: unknown[] }) {
  return fetch(`${BASE_URL}/api/rolling-schedule-rules`, {
    method: 'PUT',
    headers: headers(true),
    body: JSON.stringify({ content }),
  }).then(res => read<RollingRuleDocument>(res));
}

export function rebuildRollingSchedules() {
  return fetch(`${BASE_URL}/api/rolling-schedules/rebuild`, {
    method: 'POST',
    headers: headers(false),
  }).then(res => read<RollingRebuildResult>(res));
}

export interface ScheduleProductOption {
  id: number;
  name: string;
  familyId: number;
  family: string;
  grade: string | null;
}

export interface ScheduleRecipeOption {
  id: number;
  name: string;
}

export interface RollingScheduleLookups {
  products: ScheduleProductOption[];
  grades: MasterRecord[];
  billets: MasterRecord[];
}

export interface RollingScheduleWrite {
  productId: number;
  grade?: string | null;
  billetTypeId?: number | null;
  recipeId?: number | null;
  bdmSetupSpeed?: number | null;
  tmSetupSpeed?: number | null;
  tonnage?: number | null;
}

export function getRollingScheduleLookups() {
  return fetch(`${BASE_URL}/api/rolling-schedules/lookups`, { headers: headers(false) }).then(res => read<RollingScheduleLookups>(res));
}

export function getRollingScheduleRecipes(productId: number) {
  return fetch(`${BASE_URL}/api/rolling-schedules/recipes?productId=${productId}`, { headers: headers(false) }).then(res => read<ScheduleRecipeOption[]>(res));
}

export function saveRollingSchedule(body: RollingScheduleWrite, id?: number) {
  return fetch(`${BASE_URL}/api/rolling-schedules${id ? `/${id}` : ''}`, {
    method: id ? 'PUT' : 'POST',
    headers: headers(true),
    body: JSON.stringify(body),
  }).then(res => read<RollingSchedule>(res));
}

export function deleteRollingSchedule(id: number) {
  return fetch(`${BASE_URL}/api/rolling-schedules/${id}`, { method: 'DELETE', headers: headers(false) }).then(res => read<{ success: boolean }>(res));
}

export interface RecipeRow {
  id: number;
  name: string;
  family: string | null;
  billetGrade: string | null;
  billetType: string | null;
  bdmSetupSpeed: number;
  tmSetupSpeed: number;
  isActive: boolean;
  rollingScheduleCount: number;
}

export interface RecipeParameter {
  id: number;
  name: string;
  value: string | null;
}

export interface RecipeDetail extends RecipeRow {
  description: string | null;
  productFamilyId: number | null;
  billetTypeId: number | null;
  values: RecipeParameter[];
}

export interface RecipeLookups {
  families: MasterRecord[];
  billetTypes: MasterRecord[];
}

export interface RecipeWrite {
  name: string;
  description?: string | null;
  productFamilyId?: number | null;
  billetTypeId?: number | null;
  billetGrade?: string | null;
  bdmSetupSpeed?: number | null;
  tmSetupSpeed?: number | null;
  isActive?: boolean;
}

export function getRecipes(family: string, billetGrade: string, page: number, pageSize: number) {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (family) params.set('family', family);
  if (billetGrade) params.set('billetGrade', billetGrade);
  return fetch(`${BASE_URL}/api/recipes?${params}`, { headers: headers(false) }).then(res => read<Page<RecipeRow>>(res));
}

export function getRecipe(id: number) {
  return fetch(`${BASE_URL}/api/recipes/${id}`, { headers: headers(false) }).then(res => read<RecipeDetail>(res));
}

export function getRecipeLookups() {
  return fetch(`${BASE_URL}/api/recipes/lookups`, { headers: headers(false) }).then(res => read<RecipeLookups>(res));
}

export function saveRecipe(body: RecipeWrite, id?: number) {
  return fetch(`${BASE_URL}/api/recipes${id ? `/${id}` : ''}`, {
    method: id ? 'PUT' : 'POST',
    headers: headers(true),
    body: JSON.stringify(body),
  }).then(res => read<RecipeDetail>(res));
}

export function deleteRecipe(id: number) {
  return fetch(`${BASE_URL}/api/recipes/${id}`, { method: 'DELETE', headers: headers(false) }).then(res => read<{ success: boolean }>(res));
}
