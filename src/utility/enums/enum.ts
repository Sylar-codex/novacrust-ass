export enum EmailTemplates {
  SIGNUP = 'signup',
  CONFIRMATION = 'confirmation',
  TRANSFER_INITIATION = 'transfer-initiation',
  DEBIT = 'debit',
  CREDIT = 'credit',
}

export enum TransactionStatus {
  SUCCESS = 'success',
  FAIL = 'fail',
  PENDING = 'pending',
  REVERSED = 'reversed',
}

export enum TransactionType {
  DEBIT = 'debit',
  CREDIT = 'credit',
  WITHDRAWAL = 'withdrawal',
  FUNDING = 'funding',
}

export enum ApplicationEvent {
  TRANSFER_APPROVED = 'TRANSFER_APPROVED',
  DEBIT_ALERT_NOTIFICATION = 'DEBIT_ALERT_NOTIFICATION',
  CREDIT_ALERT_NOTIFICATION = 'CREDIT_ALERT_NOTIFICATION',
}
