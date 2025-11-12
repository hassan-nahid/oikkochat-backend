import { Router } from "express";
import { AuthRoutes } from "../modules/auth/auth.route";
import { UserRoutes } from "../modules/user/user.routes";
import { OtpRoutes } from "../modules/otp/otp.route";
import { MessageRoutes } from "../modules/message/message.routes";


export const router = Router()

const moduleRoutes = [
    {
        path: "/auth",
        route: AuthRoutes
    },
    {
        path: "/user",
        route: UserRoutes
    },
    {
        path: "/otp",
        route: OtpRoutes
    },
    {
        path: "/message",
        route: MessageRoutes
    },

]


moduleRoutes.forEach((route) => {
    router.use(route.path, route.route)
})