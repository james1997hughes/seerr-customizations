import { DbAwareColumn, resolveDbType } from '@server/utils/DbColumnHelper';
import {
  Column,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export interface LetterboxdCachedFilm {
  slug: string;
  tmdbId: number;
  title: string;
  year?: number;
}

@Entity()
export class LetterboxdCache {
  @PrimaryGeneratedColumn()
  public id: number;

  @Column({ unique: true })
  public key: string;

  @Column({ nullable: true })
  public topSlug?: string;

  @Column({ type: 'text', default: '[]' })
  public items: string;

  @DbAwareColumn({ type: 'datetime', default: () => 'CURRENT_TIMESTAMP' })
  public createdAt: Date;

  @UpdateDateColumn({
    type: resolveDbType('datetime'),
    default: () => 'CURRENT_TIMESTAMP',
  })
  public updatedAt: Date;

  constructor(init?: Partial<LetterboxdCache>) {
    Object.assign(this, init);
  }

  public getParsedItems(): LetterboxdCachedFilm[] {
    try {
      const parsed = JSON.parse(this.items);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
}

export default LetterboxdCache;
