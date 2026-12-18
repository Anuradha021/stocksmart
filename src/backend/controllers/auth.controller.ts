import type { RequestHandler } from 'express';
import type { AuthService } from '../services/auth.service';
import { getCurrentUser } from '../middleware/authenticate';

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  login: RequestHandler = async (req, res) => {
    res.status(200).json(await this.authService.login(req.body));
  };

  logout: RequestHandler = async (_req, res) => {
    await this.authService.logout(getCurrentUser(res).id);
    res.status(204).send();
  };

  changePassword: RequestHandler = async (req, res) => {
    res.status(200).json(await this.authService.changePassword(getCurrentUser(res).id, req.body));
  };

  getMe: RequestHandler = async (_req, res) => {
    res.status(200).json(await this.authService.getCurrentUser(getCurrentUser(res).id));
  };
}
