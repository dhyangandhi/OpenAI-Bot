import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { deletefile, downloadFile, listFiles } from "../controllers/filecontroller.js";

const fileRouter = Router();

fileRouter.use(requireAuth);

fileRouter.get('/', listFiles)
fileRouter.get('/:id/download', downloadFile);
fileRouter.delete('/:id', deletefile);

export default fileRouter;