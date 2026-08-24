import { Router } from "express";
import { AuthService } from "../../domain/auth/AuthService";
import { MasterDataService, type CreateCategoryInput, type CreateDepartmentInput, type UpdateCategoryInput, type UpdateDepartmentInput } from "../../domain/masterData/MasterDataService";
import { toCategoryDto, toDepartmentDto } from "../../domain/masterData/types";
import { authenticate, requireAdmin } from "./authMiddleware";
import { schemas, validate } from "./validation";

export function createMasterDataRouter(auth: AuthService, service: MasterDataService): Router {
  const router = Router();
  const authenticated = authenticate(auth);
  const admin = [authenticated, requireAdmin(auth)];

  router.get("/departments", authenticated, validate("query", schemas.listDepartments), async (req, res, next) => {
    try { const { status } = req.validated as { status?: "ACTIVE" | "INACTIVE" }; const records = await service.listDepartments(req.currentUser!, status); res.json({ data: records.map(toDepartmentDto) }); } catch (error) { next(error); }
  });
  router.post("/departments", ...admin, validate("body", schemas.createDepartment), async (req, res, next) => {
    try { const record = await service.createDepartment(req.validated as CreateDepartmentInput, req.currentUser!); res.status(201).json({ data: toDepartmentDto(record) }); } catch (error) { next(error); }
  });
  router.get("/departments/:departmentId", authenticated, validate("params", schemas.departmentId), validate("query", schemas.emptyQuery), async (req, res, next) => {
    try { const { departmentId } = req.validated as { departmentId: string }; res.json({ data: toDepartmentDto(await service.getDepartment(departmentId, req.currentUser!)) }); } catch (error) { next(error); }
  });
  router.patch("/departments/:departmentId", ...admin, validate("params", schemas.departmentId), (req, _res, next) => { req.params = req.validated as { departmentId: string }; next(); }, validate("body", schemas.updateDepartment), async (req, res, next) => {
    try { const record = await service.updateDepartment(req.params.departmentId!, req.validated as UpdateDepartmentInput, req.currentUser!); res.json({ data: toDepartmentDto(record) }); } catch (error) { next(error); }
  });

  router.get("/categories", authenticated, validate("query", schemas.listCategories), async (req, res, next) => {
    try { const { status } = req.validated as { status?: "ACTIVE" | "INACTIVE" }; const records = await service.listCategories(req.currentUser!, status); res.json({ data: records.map(toCategoryDto) }); } catch (error) { next(error); }
  });
  router.post("/categories", ...admin, validate("body", schemas.createCategory), async (req, res, next) => {
    try { const record = await service.createCategory(req.validated as CreateCategoryInput, req.currentUser!); res.status(201).json({ data: toCategoryDto(record) }); } catch (error) { next(error); }
  });
  router.get("/categories/:categoryId", authenticated, validate("params", schemas.categoryId), validate("query", schemas.emptyQuery), async (req, res, next) => {
    try { const { categoryId } = req.validated as { categoryId: string }; res.json({ data: toCategoryDto(await service.getCategory(categoryId, req.currentUser!)) }); } catch (error) { next(error); }
  });
  router.patch("/categories/:categoryId", ...admin, validate("params", schemas.categoryId), (req, _res, next) => { req.params = req.validated as { categoryId: string }; next(); }, validate("body", schemas.updateCategory), async (req, res, next) => {
    try { const record = await service.updateCategory(req.params.categoryId!, req.validated as UpdateCategoryInput, req.currentUser!); res.json({ data: toCategoryDto(record) }); } catch (error) { next(error); }
  });
  return router;
}
