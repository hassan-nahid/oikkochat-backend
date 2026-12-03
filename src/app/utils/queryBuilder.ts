import { Query } from "mongoose";
import { excludeField } from "./constants";
import { sanitizeObject } from "../middlewares/security";

const escapeRegex = (str: string): string =>
    str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const MAX_PAGE_LIMIT = 100;

export class QueryBuilder<T> {
    public modelQuery: Query<T[], T>;
    public readonly query: Record<string, string>;

    constructor(modelQuery: Query<T[], T>, query: Record<string, string>) {
        this.modelQuery = modelQuery;
        this.query = query;
    }

    filter(): this {
        const rawFilter = sanitizeObject({ ...this.query }) as Record<string, unknown>;

        for (const field of excludeField) {
            delete rawFilter[field];
        }

        // Only allow primitive filter values to prevent NoSQL operator injection
        const safeFilter: Record<string, string | number | boolean> = {};
        for (const [key, value] of Object.entries(rawFilter)) {
            if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
                safeFilter[key] = value;
            }
        }

        if (Object.keys(safeFilter).length > 0) {
            this.modelQuery = this.modelQuery.find(safeFilter);
        }

        return this;
    }

    search(searchableField: string[]): this {
        const searchTerm = (this.query.searchTerm || "").trim();
        if (searchTerm && searchableField.length > 0) {
            const escapedTerm = escapeRegex(searchTerm);
            const searchQuery = {
                $or: searchableField.map(field => ({ [field]: { $regex: escapedTerm, $options: "i" } })),
            };
            this.modelQuery = this.modelQuery.find(searchQuery);
        }
        return this;
    }

    sort(): this {
        const sort = this.query.sort || "-createdAt";
        this.modelQuery = this.modelQuery.sort(sort);
        return this;
    }

    fields(): this {
        const requestedFields = this.query.fields
            ?.split(",")
            .map((f) => f.trim())
            .filter((f) => f && !/^[+-]?password$/i.test(f));

        const fields = requestedFields?.length ? requestedFields.join(" ") : "-password";
        this.modelQuery = this.modelQuery.select(fields);
        return this;
    }

    paginate(): this {
        const page = Math.max(Number(this.query.page) || 1, 1);
        const limit = Math.min(Math.max(Number(this.query.limit) || 10, 1), MAX_PAGE_LIMIT);
        const skip = (page - 1) * limit;

        this.modelQuery = this.modelQuery.skip(skip).limit(limit);
        return this;
    }

    build() {
        return this.modelQuery;
    }

    async getMeta() {
        const filter = this.modelQuery.getFilter();
        const totalDocuments = await this.modelQuery.model.countDocuments(filter);

        const page = Math.max(Number(this.query.page) || 1, 1);
        const limit = Math.min(Math.max(Number(this.query.limit) || 10, 1), MAX_PAGE_LIMIT);

        const totalPage = Math.ceil(totalDocuments / limit);

        return { page, limit, total: totalDocuments, totalPage };
    }
}
