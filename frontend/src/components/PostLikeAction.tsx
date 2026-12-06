import { readPostLikes } from "../api/postLikes";
import { useUser } from "../context/userContext";
import { useCreatePostLike, useDeletePostLike } from "../hooks/postLikes";
import useSnackBar from "../hooks/useSnackBar";
import { Box, Button, IconButton, Snackbar } from "@mui/material";
import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import ThumbUpIcon from "@mui/icons-material/ArrowUpward";
import ThumbDownIcon from "@mui/icons-material/ArrowDownward";

type LikeType = -1 | 0 | 1;

type Props = {
    postID: number;
    topicID: number;
    likesCount: number;
};

const PostLikeAction: React.FC<Props> = ({ postID, topicID, likesCount }) => {
    const { user } = useUser();
    const { snackBar, showSnackBar, handleSnackBarClose } = useSnackBar();
    const mutationOptions = { onError: () => showSnackBar("Failed to update vote.") };
    const [likeStatus, setLikeStatus] = useState<LikeType>(0);
    const { data: postLikesData } = useQuery({
        queryKey: ["postLikes", postID, user],
        queryFn: () => readPostLikes(postID),
        enabled: postID > 0, // only query if id is valid
    });

    const createPostLikeMutation = useCreatePostLike(postID, topicID, user);
    const deletePostLikeMutation = useDeletePostLike(postID, topicID, user);

    // Sync likeStatus with query data
    useEffect(() => {
        if (postLikesData) {
            setLikeStatus(postLikesData.likeType);
        }
    }, [postLikesData]);

    const dislikeColor = likeStatus === -1 ? "secondary" : "primary";

    const handleLikeUpdate = () => {
        if (likeStatus === 1) {
            // Already liked, remove like
            deletePostLikeMutation.mutate({ id: postID, postID, likeType: likeStatus }, mutationOptions);
            setLikeStatus(0);
        } else {
            // Not liked or disliked, add like
            createPostLikeMutation.mutate({ postID, likeType: 1 }, mutationOptions);
            setLikeStatus(1);
        }
    };

    const handleDislikeUpdate = () => {
        if (likeStatus === -1) {
            // Already disliked, remove dislike
            deletePostLikeMutation.mutate({ id: postID, postID, likeType: likeStatus }, mutationOptions);
            setLikeStatus(0);
        } else {
            // Not disliked or liked, add dislike
            createPostLikeMutation.mutate({ postID, likeType: -1 }, mutationOptions);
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
                aria-label="Like post"
                aria-pressed={likeStatus === 1}
                disabled={createPostLikeMutation.isPending || deletePostLikeMutation.isPending}
            >
                {likesCount}
            </Button>
            <IconButton
                onClick={handleDislikeUpdate}
                color={dislikeColor}
                aria-label="Dislike post"
                aria-pressed={likeStatus === -1}
                disabled={createPostLikeMutation.isPending || deletePostLikeMutation.isPending}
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
export default PostLikeAction;
