import { readCommentLikes } from "../api/commentLikes";
import { useUser } from "../context/userContext";
import { useCreateCommentLike, useDeleteCommentLike } from "../hooks/commentLikes";
import useSnackBar from "../hooks/useSnackBar";
import { Box, Button, IconButton, Snackbar } from "@mui/material";
import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import ThumbUpIcon from "@mui/icons-material/ArrowUpward";
import ThumbDownIcon from "@mui/icons-material/ArrowDownward";

type LikeType = -1 | 0 | 1;

type Props = {
    commentID: number;
    postID: number;
    likesCount: number;
};

const CommentLikeAction: React.FC<Props> = ({ commentID, postID, likesCount }) => {
    const { user } = useUser();
    const { snackBar, showSnackBar, handleSnackBarClose } = useSnackBar();
    const mutationOptions = { onError: () => showSnackBar("Failed to update vote.") };
    const createCommentLikeMutation = useCreateCommentLike(commentID, postID, user);
    const deleteCommentLikeMutation = useDeleteCommentLike(commentID, postID, user);
    const [likeStatus, setLikeStatus] = useState<LikeType>(0);
    const { data: commentLikesData } = useQuery({
        queryKey: ["commentLikes", commentID, user],
        queryFn: () => readCommentLikes(commentID),
        enabled: commentID > 0, // only query if id is valid
    });

    // Sync likeStatus with query data
    useEffect(() => {
        if (commentLikesData) {
            setLikeStatus(commentLikesData.likeType);
        }
    }, [commentLikesData]);

    const dislikeColor = likeStatus === -1 ? "secondary" : "primary";

    const handleLikeUpdate = () => {
        if (likeStatus === 1) {
            // Already liked, remove like
            deleteCommentLikeMutation.mutate({ id: commentID, commentID, likeType: likeStatus }, mutationOptions);
            setLikeStatus(0);
        } else {
            // Not liked or disliked, add like
            createCommentLikeMutation.mutate({ commentID, likeType: 1 }, mutationOptions);
            setLikeStatus(1);
        }
    };

    const handleDislikeUpdate = () => {
        if (likeStatus === -1) {
            // Already disliked, remove dislike
            deleteCommentLikeMutation.mutate({ id: commentID, commentID, likeType: likeStatus }, mutationOptions);
            setLikeStatus(0);
        } else {
            // Not disliked or liked, add dislike
            createCommentLikeMutation.mutate({ commentID, likeType: -1 }, mutationOptions);
            setLikeStatus(-1);
        }
    };

    return (
        <Box className="vote-controls">
            <Button
                variant="outlined"
                startIcon={<ThumbUpIcon fontSize="small" />}
                onClick={handleLikeUpdate}
                color="secondary"
                aria-label="Like comment"
                aria-pressed={likeStatus === 1}
                disabled={createCommentLikeMutation.isPending || deleteCommentLikeMutation.isPending}
            >
                {likesCount}
            </Button>
            <IconButton
                onClick={handleDislikeUpdate}
                color={dislikeColor}
                aria-label="Dislike comment"
                aria-pressed={likeStatus === -1}
                disabled={createCommentLikeMutation.isPending || deleteCommentLikeMutation.isPending}
            >
                <ThumbDownIcon fontSize="small" />
            </IconButton>
            <Snackbar
                open={snackBar.open}
                autoHideDuration={2500}
                onClose={handleSnackBarClose}
                message={snackBar.message}
                anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
            />
        </Box>
    );
};
export default CommentLikeAction;
