import { NextFunction,Request,Response } from "express";

const adminMiddleware = async (req:Request,res:Response,next:NextFunction) => {
    try {
        const role = req.user?.role;

        if(role === 'USER'){
            return res.status(403).json({
                message:"user role is not allowed"
            })
        }

        next();
    } catch (error) {
        if(error instanceof Error){
            console.log("admin middleware ",error.message)
            return res.status(500).json({
                error:error.message
            })
        }
    }
}

export default adminMiddleware;