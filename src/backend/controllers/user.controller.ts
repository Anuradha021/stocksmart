import type { RequestHandler } from 'express';
import type { UserService } from '../services/user.service';
import { getCurrentUser } from '../middleware/authenticate';

type UserIdParams = { id: string };

export class UserController {
  constructor(private readonly userService: UserService) {}

  createUser: RequestHandler = async (req, res) => {
    res.status(201).json(await this.userService.createUser(getCurrentUser(res).id, req.body));
  };

  listUsers: RequestHandler = async (_req, res) => {
    res.status(200).json(await this.userService.listUsers());
  };

  updateUser: RequestHandler<UserIdParams> = async (req, res) => {
    res.status(200).json(await this.userService.updateUser(getCurrentUser(res).id, req.params.id, req.body));
  };

  deactivateUser: RequestHandler<UserIdParams> = async (req, res) => {
    res.status(200).json(await this.userService.deactivateUser(getCurrentUser(res).id, req.params.id));
  };

  resetUserPassword: RequestHandler<UserIdParams> = async (req, res) => {
    const ownerId = getCurrentUser(res).id;
    res.status(200).json(await this.userService.resetUserPassword(ownerId, req.params.id, req.body));
  };
}
