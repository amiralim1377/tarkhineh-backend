import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthenticatedPrincipal } from '../../../../identity-access/presentation/http/auth/contracts/authentication-strategy.js';
import { AuthType } from '../../../../identity-access/presentation/http/auth/contracts/auth-type.enum.js';
import { Auth } from '../../../../identity-access/presentation/http/auth/decorators/auth.decorator.js';
import { CurrentUser } from '../../../../identity-access/presentation/http/auth/decorators/current-user.decorator.js';
import {
  ApiProblemBadRequestResponse,
  ApiProblemResponse,
  ApiProblemServiceUnavailableResponse,
  ApiProblemUnauthorizedResponse,
} from '../../../../../shared/presentation/http/api-problem-response.decorator.js';
import { ActivateBranchMemberCommand } from '../../../application/commands/activate-branch-member/activate-branch-member.command.js';
import { ActivateBranchCommand } from '../../../application/commands/activate-branch/activate-branch.command.js';
import { AddBranchMemberCommand } from '../../../application/commands/add-branch-member/add-branch-member.command.js';
import { CreateBranchCommand } from '../../../application/commands/create-branch/create-branch.command.js';
import { DeactivateBranchCommand } from '../../../application/commands/deactivate-branch/deactivate-branch.command.js';
import { RemoveBranchMemberCommand } from '../../../application/commands/remove-branch-member/remove-branch-member.command.js';
import { SetBranchWorkingHoursCommand } from '../../../application/commands/set-branch-working-hours/set-branch-working-hours.command.js';
import { SuspendBranchMemberCommand } from '../../../application/commands/suspend-branch-member/suspend-branch-member.command.js';
import { UpdateBranchCommand } from '../../../application/commands/update-branch/update-branch.command.js';
import { GetBranchByIdQuery } from '../../../application/queries/get-branch-by-id/get-branch-by-id.query.js';
import { GetBranchMemberByIdQuery } from '../../../application/queries/get-branch-member-by-id/get-branch-member-by-id.query.js';
import { GetBranchMembersQuery } from '../../../application/queries/get-branch-members/get-branch-members.query.js';
import { GetBranchWorkingHoursQuery } from '../../../application/queries/get-branch-working-hours/get-branch-working-hours.query.js';
import { GetOrganizationBranchesQuery } from '../../../application/queries/get-organization-branches/get-organization-branches.query.js';
import { AddBranchMemberRequestDto } from '../dto/add-branch-member.request.dto.js';
import { AddBranchMemberResponseDto } from '../dto/add-branch-member.response.dto.js';
import { BranchIdResponseDto } from '../dto/branch-id-response.dto.js';
import { CreateBranchResponseDto } from '../dto/create-branch-response.dto.js';
import { CreateBranchDto } from '../dto/create-branch.dto.js';
import { GetBranchByIdResponseDto } from '../dto/get-branch-by-id-response.dto.js';
import { GetBranchMemberByIdResponseDto } from '../dto/get-branch-member-by-id-response.dto.js';
import { GetBranchMembersQueryDto } from '../dto/get-branch-members-query.dto.js';
import { GetBranchMembersResponseDto } from '../dto/get-branch-members-response.dto.js';
import { GetBranchWorkingHoursResponseDto } from '../dto/get-branch-working-hours-response.dto.js';
import { GetOrganizationBranchesQueryDto } from '../dto/get-organization-branches-query.dto.js';
import { GetOrganizationBranchesResponseDto } from '../dto/get-organization-branches-response.dto.js';
import { SetBranchWorkingHoursDto } from '../dto/set-branch-working-hours.dto.js';
import { UpdateBranchResponseDto } from '../dto/update-branch-response.dto.js';
import { UpdateBranchDto } from '../dto/update-branch.dto.js';

@ApiTags('Organization Branches')
@Auth(AuthType.Bearer, AuthType.Cookie)
@ApiBearerAuth()
@Controller('organizations/:organizationId/branches')
export class OrganizationBranchesController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'List Organization Branches',
    description:
      'Retrieves a paginated list of branches belonging to the specified organization.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiOkResponse({
    description: 'Branches retrieved successfully.',
    type: GetOrganizationBranchesResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The query parameters are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'The actor is not authorized to view organization branches.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The specified Organization was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getBranches(
    @Param('organizationId') organizationId: string,
    @Query() query: GetOrganizationBranchesQueryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<GetOrganizationBranchesResponseDto> {
    const result = await this.queryBus.execute(
      new GetOrganizationBranchesQuery({
        actorUserId: principal.userId,
        organizationId,
        ...(query.status === undefined ? {} : { status: query.status }),
        ...(query.search === undefined ? {} : { search: query.search }),
        page: query.page,
        pageSize: query.pageSize,
      }),
    );

    return GetOrganizationBranchesResponseDto.from(result);
  }

  @Get(':branchId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get a Branch By ID',
    description:
      'Retrieves branch details within the specified organization after verifying authorization.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'branchId',
    description: 'The Branch identifier.',
  })
  @ApiOkResponse({
    description: 'Branch retrieved successfully.',
    type: GetBranchByIdResponseDto,
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'The actor is not authorized to view this branch.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The Organization or Branch was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getBranchById(
    @Param('organizationId') organizationId: string,
    @Param('branchId') branchId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<GetBranchByIdResponseDto> {
    const result = await this.queryBus.execute(
      new GetBranchByIdQuery({
        actorUserId: principal.userId,
        organizationId,
        branchId,
      }),
    );

    return GetBranchByIdResponseDto.from(result);
  }

  @Get(':branchId/members')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'List Branch Members',
    description:
      'Retrieves a paginated list of branch memberships for the specified branch.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'branchId',
    description: 'The Branch identifier.',
  })
  @ApiOkResponse({
    description: 'Branch members retrieved successfully.',
    type: GetBranchMembersResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The query parameters are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'The actor is not authorized to view branch members.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The Organization or Branch was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getBranchMembers(
    @Param('organizationId') organizationId: string,
    @Param('branchId') branchId: string,
    @Query() query: GetBranchMembersQueryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<GetBranchMembersResponseDto> {
    const result = await this.queryBus.execute(
      new GetBranchMembersQuery({
        actorUserId: principal.userId,
        organizationId,
        branchId,
        ...(query.status === undefined ? {} : { status: query.status }),
        ...(query.search === undefined ? {} : { search: query.search }),
        page: query.page,
        pageSize: query.pageSize,
      }),
    );

    return GetBranchMembersResponseDto.from(result);
  }

  @Get(':branchId/members/:membershipId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get Branch Member By ID',
    description: 'Retrieves details of a specific branch membership.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'branchId',
    description: 'The Branch identifier.',
  })
  @ApiParam({
    name: 'membershipId',
    description: 'The Branch Membership identifier.',
  })
  @ApiOkResponse({
    description: 'Branch member retrieved successfully.',
    type: GetBranchMemberByIdResponseDto,
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'The actor is not authorized to view branch members.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description:
      'The Organization, Branch, or Branch Membership was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getBranchMemberById(
    @Param('organizationId') organizationId: string,
    @Param('branchId') branchId: string,
    @Param('membershipId') membershipId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<GetBranchMemberByIdResponseDto> {
    const result = await this.queryBus.execute(
      new GetBranchMemberByIdQuery({
        actorUserId: principal.userId,
        organizationId,
        branchId,
        membershipId,
      }),
    );

    return GetBranchMemberByIdResponseDto.from(result);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create a Branch',
    description:
      'Creates a new Branch within the specified Organization after validating the actor authorization.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiBody({
    type: CreateBranchDto,
  })
  @ApiCreatedResponse({
    description: 'Branch created successfully.',
    type: CreateBranchResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request body is invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to create a Branch.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The specified Organization was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description:
      'The Organization is suspended or a Branch with the supplied slug already exists.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'The Branch data violates a domain business rule.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async createBranch(
    @Param('organizationId') organizationId: string,
    @Body() body: CreateBranchDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CreateBranchResponseDto> {
    const result = await this.commandBus.execute(
      new CreateBranchCommand(principal.userId, {
        organizationId,
        nameFa: body.nameFa,
        nameEn: body.nameEn,
        slug: body.slug,
        phoneNumber: body.phoneNumber,
        addressFa: body.addressFa,
        addressEn: body.addressEn,
        cityFa: body.cityFa,
        cityEn: body.cityEn,
        postalCode: body.postalCode,
        countryCode: body.countryCode,
        latitude: body.latitude,
        longitude: body.longitude,
        timeZoneId: body.timeZoneId,
      }),
    );

    return CreateBranchResponseDto.from(result);
  }

  @Patch(':branchId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Update a Branch',
    description:
      'Updates branch profile information after validating the actor authorization within the Organization or Branch scope.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'branchId',
    description: 'The Branch identifier.',
  })
  @ApiBody({
    type: UpdateBranchDto,
  })
  @ApiOkResponse({
    description: 'Branch updated successfully.',
    type: UpdateBranchResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request body is invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to update this Branch.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The Organization or Branch was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description: 'The Organization is suspended.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'The Branch data violates a domain business rule.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async updateBranch(
    @Param('organizationId') organizationId: string,
    @Param('branchId') branchId: string,
    @Body() body: UpdateBranchDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<UpdateBranchResponseDto> {
    const result = await this.commandBus.execute(
      new UpdateBranchCommand(principal.userId, organizationId, branchId, body),
    );

    return UpdateBranchResponseDto.from(result);
  }

  @Patch(':branchId/activate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Activate a Branch',
    description: 'Activates an inactive branch within an active organization.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'branchId',
    description: 'The Branch identifier.',
  })
  @ApiOkResponse({
    description: 'Branch activated successfully.',
    type: BranchIdResponseDto,
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'The actor is not authorized to manage branch status.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The Organization or Branch was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description: 'The Organization is suspended.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async activateBranch(
    @Param('organizationId') organizationId: string,
    @Param('branchId') branchId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<BranchIdResponseDto> {
    const result = await this.commandBus.execute(
      new ActivateBranchCommand(principal.userId, organizationId, branchId),
    );

    return BranchIdResponseDto.from(result);
  }

  @Patch(':branchId/deactivate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Deactivate a Branch',
    description: 'Deactivates an active branch within an active organization.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'branchId',
    description: 'The Branch identifier.',
  })
  @ApiOkResponse({
    description: 'Branch deactivated successfully.',
    type: BranchIdResponseDto,
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'The actor is not authorized to manage branch status.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The Organization or Branch was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description: 'The Organization is suspended.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async deactivateBranch(
    @Param('organizationId') organizationId: string,
    @Param('branchId') branchId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<BranchIdResponseDto> {
    const result = await this.commandBus.execute(
      new DeactivateBranchCommand(principal.userId, organizationId, branchId),
    );

    return BranchIdResponseDto.from(result);
  }

  @Get(':branchId/working-hours')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get Branch Working Hours',
    description: 'Retrieves the weekly working schedule of the branch.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'branchId',
    description: 'The Branch identifier.',
  })
  @ApiOkResponse({
    description: 'Branch working hours retrieved successfully.',
    type: GetBranchWorkingHoursResponseDto,
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'The actor is not authorized to view this branch.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The Organization or Branch was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getBranchWorkingHours(
    @Param('organizationId') organizationId: string,
    @Param('branchId') branchId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<GetBranchWorkingHoursResponseDto> {
    const result = await this.queryBus.execute(
      new GetBranchWorkingHoursQuery({
        actorUserId: principal.userId,
        organizationId,
        branchId,
      }),
    );

    return GetBranchWorkingHoursResponseDto.from(result);
  }

  @Put(':branchId/working-hours')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Set Branch Working Hours',
    description:
      'Replaces the weekly working schedule of a branch after validating period boundaries and non-overlap invariants.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'branchId',
    description: 'The Branch identifier.',
  })
  @ApiBody({ type: SetBranchWorkingHoursDto })
  @ApiOkResponse({
    description: 'Branch working hours updated successfully.',
    type: BranchIdResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request body is invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'The actor is not authorized to update this branch.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The Organization or Branch was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description: 'The Organization is suspended.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'Working hours violate domain schedule invariants.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async setBranchWorkingHours(
    @Param('organizationId') organizationId: string,
    @Param('branchId') branchId: string,
    @Body() body: SetBranchWorkingHoursDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<BranchIdResponseDto> {
    const result = await this.commandBus.execute(
      new SetBranchWorkingHoursCommand(
        principal.userId,
        organizationId,
        branchId,
        { days: body.days },
      ),
    );

    return BranchIdResponseDto.from(result);
  }

  @Post(':branchId/members')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Add a Branch Member',
    description:
      'Adds an existing active user as an active member of the specified Branch after validating the actor authorization.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'branchId',
    description: 'The Branch identifier.',
  })
  @ApiBody({
    type: AddBranchMemberRequestDto,
  })
  @ApiCreatedResponse({
    description: 'Branch member added successfully.',
    type: AddBranchMemberResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request body is invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to add members to this Branch.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The Organization, Branch, or target User was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description:
      'The Organization is suspended, the Branch is inactive, or the target User already has an incompatible membership.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async addBranchMember(
    @Param('organizationId') organizationId: string,
    @Param('branchId') branchId: string,
    @Body() body: AddBranchMemberRequestDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<AddBranchMemberResponseDto> {
    const result = await this.commandBus.execute(
      new AddBranchMemberCommand(
        principal.userId,
        organizationId,
        branchId,
        body.memberUserId,
      ),
    );

    return AddBranchMemberResponseDto.from(result);
  }

  @Patch(':branchId/members/:membershipId/activate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Activate a Branch Member',
    description:
      'Activates an invited or suspended branch membership when the organization, branch, and parent organization membership are active.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({ name: 'branchId', description: 'The Branch identifier.' })
  @ApiParam({
    name: 'membershipId',
    description: 'The Branch Membership identifier.',
  })
  @ApiOkResponse({
    description: 'Branch membership activated successfully.',
    type: AddBranchMemberResponseDto,
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'The actor is not authorized to update branch memberships.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description:
      'The Organization, Branch, or Branch Membership was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description:
      'Organization is suspended, branch is inactive, organization membership is not active, or membership is removed.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async activateBranchMember(
    @Param('organizationId') organizationId: string,
    @Param('branchId') branchId: string,
    @Param('membershipId') membershipId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<AddBranchMemberResponseDto> {
    const result = await this.commandBus.execute(
      new ActivateBranchMemberCommand(
        principal.userId,
        organizationId,
        branchId,
        membershipId,
      ),
    );

    return AddBranchMemberResponseDto.from(result);
  }

  @Patch(':branchId/members/:membershipId/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Suspend a Branch Member',
    description: 'Suspends an active branch membership.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({ name: 'branchId', description: 'The Branch identifier.' })
  @ApiParam({
    name: 'membershipId',
    description: 'The Branch Membership identifier.',
  })
  @ApiOkResponse({
    description: 'Branch membership suspended successfully.',
    type: AddBranchMemberResponseDto,
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'The actor is not authorized to update branch memberships.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description:
      'The Organization, Branch, or Branch Membership was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description:
      'Organization is suspended or membership is in a non-suspendable state.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async suspendBranchMember(
    @Param('organizationId') organizationId: string,
    @Param('branchId') branchId: string,
    @Param('membershipId') membershipId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<AddBranchMemberResponseDto> {
    const result = await this.commandBus.execute(
      new SuspendBranchMemberCommand(
        principal.userId,
        organizationId,
        branchId,
        membershipId,
      ),
    );

    return AddBranchMemberResponseDto.from(result);
  }

  @Patch(':branchId/members/:membershipId/remove')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Remove a Branch Member',
    description: 'Logically removes a branch membership.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({ name: 'branchId', description: 'The Branch identifier.' })
  @ApiParam({
    name: 'membershipId',
    description: 'The Branch Membership identifier.',
  })
  @ApiOkResponse({
    description: 'Branch membership removed successfully.',
    type: AddBranchMemberResponseDto,
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'The actor is not authorized to remove branch memberships.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description:
      'The Organization, Branch, or Branch Membership was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description: 'The Organization is suspended.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async removeBranchMember(
    @Param('organizationId') organizationId: string,
    @Param('branchId') branchId: string,
    @Param('membershipId') membershipId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<AddBranchMemberResponseDto> {
    const result = await this.commandBus.execute(
      new RemoveBranchMemberCommand(
        principal.userId,
        organizationId,
        branchId,
        membershipId,
      ),
    );

    return AddBranchMemberResponseDto.from(result);
  }
}
