export type PartRequestSource = 'PM' | 'BREAKDOWN';

export interface PartRequestSubsystemOption {
  id: number;
  name: string;
}

export interface PartRequestDialogContext {
  requestFrom: PartRequestSource;
  parentId: number;
  parentCode: string;
  equipmentName: string;
  subsystems: PartRequestSubsystemOption[];
  lockedProjectSubsystemId?: number | null;
}

export interface MasterPart {
  id: number;
  partCode: string;
  partName: string;
  specification?: string | null;
  uom?: string | null;
  minStockQty?: number | null;
  maxStockQty?: number | null;
}

export interface MasterPartListResponse {
  parts: MasterPart[];
}

export interface PartRequestItemRow {
  rowId: string;
  partId: number | null;
  partName: string;
  partNumber: string;
  partDescription: string;
  uom: string;
  minStockQty: number | null;
  maxStockQty: number | null;
  requestedQty: number;
}

export interface SavePartRequestItem {
  partId: number;
  requestedQty: number;
}

export interface SavePartRequestPayload {
  requestFrom: PartRequestSource;
  parentId: number;
  projectSubsystemId: number;
  remarks?: string;
  items: SavePartRequestItem[];
}

export interface PartRequestItemByParent {
  id: number;
  partId: number;
  partName: string;
  partNumber?: string | null;
  partDescription?: string | null;
  uom?: string | null;
  requestedQty: number;
  allocatedQty: number;
  consumedQty: number;
  returnedQty: number;
}

export interface PartRequestByParent {
  id: number;
  code: string;
  requestFrom: PartRequestSource;
  parentId?: number | null;
  projectSubsystemId: number;
  subsystemName: string;
  statusId: number;
  statusName: string;
  requestedOn: string;
  remarks?: string | null;
  items: PartRequestItemByParent[];
}

export interface PartRequestByParentListResponse {
  requests: PartRequestByParent[];
}

export interface PartConsumptionState {
  itemId: number;
  consumedQty: number;
  returnedQty: number;
}

export interface ClosePmExecutionPartItem {
  itemId: number;
  consumedQty: number;
  returnedQty: number;
}

export interface FlatPartRequestRow {
  requestId: number;
  requestCode: string;
  statusName: string;
  requestedOn: string;
  item: PartRequestItemByParent;
}

export function flattenPartRequestRows(requests: PartRequestByParent[]): FlatPartRequestRow[] {
  return requests.flatMap((request) =>
    request.items.map((item) => ({
      requestId: request.id,
      requestCode: request.code,
      statusName: request.statusName,
      requestedOn: request.requestedOn,
      item,
    })),
  );
}

export function countPartRequestItems(requests: PartRequestByParent[]): number {
  return requests.reduce((total, request) => total + request.items.length, 0);
}

export function newPartRequestItemRow(): PartRequestItemRow {
  return {
    rowId: crypto.randomUUID(),
    partId: null,
    partName: '',
    partNumber: '',
    partDescription: '',
    uom: '',
    minStockQty: null,
    maxStockQty: null,
    requestedQty: 0,
  };
}
