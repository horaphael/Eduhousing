/**
 * Users controller — Dev E
 * POST /users/verify-email  → F2 verification email
 * GET  /users/me            → profil connecte
 * PATCH /users/me           → F4 completer profil
 */
import {
  Body,
  Controller,
  Get,
  Headers,
  Patch,
  UnauthorizedException,
} from "@nestjs/common";
import { UsersService } from "./users.service";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function requireUserId(header?: string): string {
  if (!header || !UUID_RE.test(header)) {
    throw new UnauthorizedException("Authentification requise");
  }
  return header;
}

@Controller("users")
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // TODO [F2]: POST /users/verify-email

  @Get("me")
  getMe(@Headers("x-user-id") userIdHeader?: string) {
    return this.usersService.getProfile(requireUserId(userIdHeader));
  }

  @Patch("me")
  updateMe(
    @Headers("x-user-id") userIdHeader: string | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    return this.usersService.updateProfile(requireUserId(userIdHeader), body);
  }
}
