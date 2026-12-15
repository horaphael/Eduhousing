import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Pool } from "pg";
import { PG_POOL } from "../../database/database.module";

const PROFILE_COLUMNS = `
  id, first_name, last_name, bio, avatar_url,
  institution, study_field,
  to_char(arrival_date, 'YYYY-MM-DD') AS arrival_date,
  to_char(departure_date, 'YYYY-MM-DD') AS departure_date
`;

const TEXT_FIELDS: Record<string, number> = {
  first_name: 80,
  last_name: 80,
  bio: 1000,
  institution: 150,
  study_field: 150,
};
const DATE_FIELDS = ["arrival_date", "departure_date"];
const NOT_NULL = ["first_name", "last_name"];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

@Injectable()
export class UsersService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  // TODO [F2]: verifyEmail(token)

  async getProfile(userId: string) {
    const { rows } = await this.pool.query(
      `SELECT ${PROFILE_COLUMNS} FROM users WHERE id = $1 AND deleted_at IS NULL`,
      [userId],
    );
    if (!rows[0]) throw new NotFoundException("Utilisateur introuvable");
    return rows[0];
  }

  async updateProfile(userId: string, data: Record<string, unknown>) {
    const sets: string[] = [];
    const values: unknown[] = [userId];

    const push = (column: string, value: unknown) => {
      values.push(value);
      sets.push(`${column} = $${values.length}`);
    };

    for (const [field, max] of Object.entries(TEXT_FIELDS)) {
      if (!(field in data)) continue;
      const raw = data[field];
      if (raw !== null && typeof raw !== "string") {
        throw new BadRequestException(`${field} invalide`);
      }
      const value = (raw ?? "").trim();
      if (value.length > max) {
        throw new BadRequestException(`${field} : ${max} caracteres maximum`);
      }
      if (value === "" && NOT_NULL.includes(field)) {
        throw new BadRequestException(`${field} est obligatoire`);
      }
      push(field, value === "" ? null : value);
    }

    for (const field of DATE_FIELDS) {
      if (!(field in data)) continue;
      const raw = data[field];
      if (raw === "" || raw === null) {
        push(field, null);
      } else if (
        typeof raw === "string" &&
        DATE_RE.test(raw) &&
        !isNaN(Date.parse(raw))
      ) {
        push(field, raw);
      } else {
        throw new BadRequestException(`${field} invalide (format AAAA-MM-JJ)`);
      }
    }

    if (sets.length === 0) return this.getProfile(userId);

    const arrival = data.arrival_date;
    const departure = data.departure_date;
    if (
      typeof arrival === "string" &&
      typeof departure === "string" &&
      arrival &&
      departure &&
      departure < arrival
    ) {
      throw new BadRequestException(
        "La date de fin doit etre apres la date d'arrivee",
      );
    }

    const { rows } = await this.pool.query(
      `UPDATE users SET ${sets.join(", ")}, updated_at = now()
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING ${PROFILE_COLUMNS}`,
      values,
    );
    if (!rows[0]) throw new NotFoundException("Utilisateur introuvable");
    return rows[0];
  }

  async getPublicProfile(userId: string) {
    const { rows } = await this.pool.query(
      `SELECT id, first_name, last_name, bio, avatar_url, institution, study_field,
              to_char(arrival_date, 'YYYY-MM-DD') AS arrival_date,
              to_char(departure_date, 'YYYY-MM-DD') AS departure_date
       FROM users WHERE id = $1 AND deleted_at IS NULL`,
      [userId],
    );
    return rows[0] ?? null;
  }

  async findById(userId: string) {
    return this.getPublicProfile(userId);
  }
}
