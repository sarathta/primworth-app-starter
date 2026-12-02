export const CONFIRM_MESSAGES = {
  header: 'Confirmation',
  deleteHeader: 'Delete Confirmation',
  save: 'Are you sure you want to save?',
  update: 'Are you sure you want to update?',
  deleteItem: (name: string) => `Are you sure you want to delete "${name}"?`,
  employeeDeleteWarning: (name: string) =>
    `Deleting "${name}" will permanently remove the employee and all related crew plan data.`,
  employeeDeleteInactiveHint:
    'You can make the employee Inactive temporarily instead. Inactive employees keep their crew plan history.',
  employeeDeleteFinal: (name: string) =>
    `This action cannot be undone. Are you absolutely sure you want to permanently delete "${name}" and all related crew plan data?`,
  employeeBulkDeleteWarning: (count: number) =>
    `Deleting ${count} employee${count === 1 ? '' : 's'} will permanently remove ${count === 1 ? 'that employee' : 'them'} and all related crew plan data. You can upload the employee list again afterwards.`,
  employeeBulkDeleteFinal: (count: number) =>
    `This action cannot be undone. Are you absolutely sure you want to permanently delete ${count} employee${count === 1 ? '' : 's'} and all related crew plan data?`,
} as const;

export const CONFIRM_BUTTONS = {
  save: 'Save',
  update: 'Update',
  cancel: 'Cancel',
  delete: 'Delete',
} as const;
