import { Router, type IRouter } from "express";
import healthRouter from "./health";
import tasksRouter from "./tasks";
import usersRouter from "./users";

const router: IRouter = Router();

router.use(healthRouter);
router.use(tasksRouter);
router.use(usersRouter);

export default router;
