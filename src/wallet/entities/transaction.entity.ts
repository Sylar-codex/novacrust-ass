import { TransactionStatus, TransactionType } from 'src/utility/enums/enum';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  BeforeInsert,
  OneToMany,
  OneToOne,
  JoinColumn,
  ManyToOne,
} from 'typeorm';
import { Wallet } from './wallet.entity';
import { User } from 'src/user/entities/user.entity';

@Entity('transaction')
export class Transaction {
  @PrimaryGeneratedColumn()
  id?: number;

  @ManyToOne(() => Wallet, (wallet) => wallet.transaction, {
    onDelete: 'CASCADE',
  })
  wallet?: Wallet;

  @ManyToOne(() => User, (user) => user.transaction, {
    onDelete: 'CASCADE',
  })
  user?: User;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  amount: number;

  @Column({ enum: TransactionStatus, default: 'pending' })
  status: TransactionStatus;

  @Column({ enum: TransactionType })
  transaction_type: TransactionType;

  @Column({ nullable: true })
  description?: string;

  @CreateDateColumn({
    type: process.env.NODE_ENV === 'test' ? 'datetime' : 'timestamp',
    default: () => 'CURRENT_TIMESTAMP',
  })
  createdAt?: Date;

  @Column({ nullable: true })
  referenceId: string;

  @UpdateDateColumn({
    type: process.env.NODE_ENV === 'test' ? 'datetime' : 'timestamp',
    default: () => 'CURRENT_TIMESTAMP',
  })
  updatedAt?: Date;
}
