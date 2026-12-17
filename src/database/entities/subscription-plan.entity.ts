import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { PaymentHistory } from './payment-history.entity';
import { UserSubscription } from './user-subscription.entity';
import { BillingCycle } from '../../modules/subscription/enums';
import { PlanFeature } from '../../shared/types/plan-feature.type';

@Entity('subscription_plans')
@Index(['payment_gateway_product_id'], { unique: true })
export class SubscriptionPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'plan_name' })
  plan_name: string;

  @Column({ type: 'text' })
  description: string;

  /**
   * Last-known amount read from the payment provider (major units). The
   * provider is the source of truth; NULL means not read yet.
   */
  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  price: number | null;

  @Column({ length: 3 })
  currency: string;

  @Column({ name: 'payment_gateway_product_id', unique: true })
  payment_gateway_product_id: string;

  @Column({ name: 'is_active', default: true })
  is_active: boolean;

  @Column({ type: 'jsonb', nullable: true })
  features: PlanFeature[];

  @Column({
    name: 'billing_cycle',
    type: 'enum',
    enum: BillingCycle,
    nullable: true,
  })
  billing_cycle: BillingCycle;

  /** Founding-rate twin of `base_plan_id`; never listed on its own. */
  @Column({ name: 'is_founding', default: false })
  is_founding: boolean;

  @Column({ name: 'base_plan_id', type: 'uuid', nullable: true })
  base_plan_id: string | null;

  // Relationships
  @OneToMany(() => PaymentHistory, (payment) => payment.subscription_plan)
  payment_history: PaymentHistory[];

  @OneToMany(
    () => UserSubscription,
    (subscription) => subscription.subscription_plan,
  )
  subscriptions: UserSubscription[];

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
